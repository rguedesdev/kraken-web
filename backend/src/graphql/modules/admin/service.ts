import { UserModel } from "../user/model";
import { GroupModel } from "../group/model";
import { MangaModel } from "../manga/model";
import { UserWalletModel } from "../wallet/model";
import { graphQLError } from "../../errors";
import { Types } from "mongoose";
import { GroupValidation } from "../group/validation";
import { ChapterModel } from "../chapter/model";
import { ChapterReactionModel } from "../chapter/reaction-model";
import { ChapterReadSessionModel } from "../chapter/read-session-model";
import { ChapterReadingProgressModel } from "../chapter/reading-progress-model";
import { UserChapterReadModel } from "../chapter/read-model";
import { CommentLikeModel, CommentModel } from "../comment/model";
import { MangaLibraryEntryModel } from "../user/library-model";
import { MangaChangeRequestModel } from "../manga/manga-change-request-model";
import { GroupMangaModel } from "../manga/group-manga-model";
import { DeletionRequestModel } from "./deletion-request-model";
import { GroupStorageTransferModel } from "../group/storage-transfer-model";
import { GroupStorageTransferService } from "../group/storage-transfer-service";
import { GroupTeamMemberModel } from "../group/group-team-model";
import { GroupFollowModel } from "../group/group-follow-model";
import { GroupClaimModel } from "../group/group-claim-model";
import MediaService from "../media/service";

async function requireAdmin(userID: string) {
  const admin = await UserModel.findById(userID).select("accountType").lean();
  if (admin?.accountType !== "HADES") {
    throw graphQLError("Apenas administradores podem acessar o painel.", "FORBIDDEN");
  }
}

async function removeTelegramPages(urls: string[]) {
  const baseURL = process.env.TG_FILESTREAM_INTERNAL_URL?.replace(/\/$/, "");
  const token = process.env.TG_FILESTREAM_UPLOAD_TOKEN;
  const messageIDs = [...new Set(urls.map((raw) => {
    try {
      const parsed = new URL(raw);
      return parsed.pathname.match(/\/(?:stream|file|media|download)\/(\d+)(?:\/|$)/)?.[1]
        ?? parsed.searchParams.get("message_id")
        ?? parsed.searchParams.get("id")
        ?? parsed.pathname.match(/\/(\d+)(?:\/|$)/)?.[1]
        ?? null;
    } catch { return null; }
  }).filter((value): value is string => Boolean(value)))];
  if (!messageIDs.length) return;
  if (!baseURL || !token) {
    console.warn("A remoção do Telegram não está configurada; a exclusão continuará sem limpar os arquivos externos.");
    return;
  }
  for (const messageID of messageIDs) {
    try {
      const response = await fetch(`${baseURL}/api/delete/${messageID}`, { method: "DELETE", headers: { "X-Upload-Token": token }, signal: AbortSignal.timeout(30_000) });
      if (!response.ok && response.status !== 404) console.warn(`O Telegram não removeu a mensagem ${messageID} (HTTP ${response.status}); a exclusão continuará.`);
    } catch (error) {
      console.warn(`Falha ao remover a mensagem ${messageID} do Telegram; a exclusão continuará.`, error);
    }
  }
}

function serializeGroup(group: any) {
  const owner = group.ownerID && typeof group.ownerID === "object" ? group.ownerID : null;
  return {
    id: String(group._id),
    name: group.name,
    description: group.description,
    country: group.country,
    suspended: group.suspended === true,
    ownerName: owner?.name ?? "Proprietário desconhecido",
    ownerUsername: owner?.username ?? "",
  };
}

class AdminService {
  static async requestDeletion(userID: string, targetType: "MANGA" | "CHAPTER", rawTargetID: string, justification: string) {
    if (!Types.ObjectId.isValid(rawTargetID)) throw graphQLError("Alvo inválido.", "BAD_USER_INPUT");
    const reason = justification.trim();
    if (reason.length < 10 || reason.length > 2000) throw graphQLError("A justificativa deve ter entre 10 e 2000 caracteres.", "BAD_USER_INPUT");
    const targetID = new Types.ObjectId(rawTargetID);
    const chapter = targetType === "CHAPTER" ? await ChapterModel.findById(targetID).select("manga group").lean() : null;
    const mangaID = targetType === "CHAPTER" ? chapter?.manga : targetID;
    const groupID = targetType === "CHAPTER" ? chapter?.group : (await GroupMangaModel.findOne({ manga: targetID, addedByUserID: userID }).select("group").lean())?.group;
    if (!mangaID || !groupID) throw graphQLError("Obra ou capítulo não encontrado.", "NOT_FOUND");
    const ownsGroup = await GroupModel.exists({ _id: groupID, ownerID: userID, suspended: { $ne: true } });
    if (!ownsGroup) throw graphQLError("Você não administra a scan deste conteúdo.", "FORBIDDEN");
    const created = await DeletionRequestModel.create({ targetType, targetID, manga: mangaID, chapter: chapter?._id ?? null, group: groupID, requester: userID, justification: reason });
    return this.serializeDeletionRequest(created._id.toString());
  }

  static async serializeDeletionRequest(id: string) {
    const request = await DeletionRequestModel.findById(id).populate("manga", "title").populate("chapter", "chapterNumber chapterTitle").populate("group", "name").populate("requester", "name username").lean();
    if (!request) throw graphQLError("Solicitação não encontrada.", "NOT_FOUND");
    const manga = request.manga as any; const chapter = request.chapter as any; const group = request.group as any; const requester = request.requester as any;
    return { id: String(request._id), targetType: request.targetType, targetID: String(request.targetID), mangaID: String(manga?._id ?? request.manga), mangaTitle: manga?.title ?? "Obra removida", chapterNumber: chapter?.chapterNumber ?? null, chapterTitle: chapter?.chapterTitle ?? null, groupID: String(group?._id ?? request.group), groupName: group?.name ?? "Scan", requesterName: requester?.name ?? "Usuário", requesterUsername: requester?.username ?? "", justification: request.justification, status: request.status, createdAt: new Date(request.createdAt).toISOString(), reviewNote: request.reviewNote ?? null };
  }

  static async getDeletionRequests(userID: string) {
    await requireAdmin(userID);
    const rows = await DeletionRequestModel.find({ status: "PENDING" }).sort({ createdAt: 1 }).select("_id").lean();
    return Promise.all(rows.map((row) => this.serializeDeletionRequest(String(row._id))));
  }

  static async reviewDeletionRequest(userID: string, rawID: string, approve: boolean, note?: string | null) {
    await requireAdmin(userID);
    if (!Types.ObjectId.isValid(rawID)) throw graphQLError("Solicitação inválida.", "BAD_USER_INPUT");
    const request = await DeletionRequestModel.findOne({ _id: rawID, status: "PENDING" }).lean();
    if (!request) throw graphQLError("Solicitação não encontrada ou já revisada.", "NOT_FOUND");
    if (approve) {
      const cleanupTransfers: any[] = [];
      const chapterRows = request.targetType === "MANGA"
        ? await ChapterModel.find({ manga: request.targetID }).select("_id group pages telegramPages").lean()
        : await ChapterModel.find({ _id: request.targetID }).select("_id group pages telegramPages").lean();
      const groupedChapters = new Map<string, typeof chapterRows>();
      for (const chapter of chapterRows) {
        const groupID = String(chapter.group);
        groupedChapters.set(groupID, [...(groupedChapters.get(groupID) ?? []), chapter]);
      }
      const groupIDs = [...groupedChapters.keys()].map((id) => new Types.ObjectId(id));
      const groups = await GroupModel.find({ _id: { $in: groupIDs } }).select("ownerID").lean();
      const ownersByGroup = new Map(groups.map((group) => [String(group._id), group.ownerID]));
      for (const [groupID, chapters] of groupedChapters) {
        const ownerID = ownersByGroup.get(groupID);
        if (!ownerID) continue;
        const chapterIDs = chapters.map((chapter) => chapter._id);
        const cleanupTransfer = await GroupStorageTransferService.createCleanupForItems(
          new Types.ObjectId(groupID),
          new Types.ObjectId(String(ownerID)),
          chapters.flatMap((chapter) => (chapter.pages ?? []).map((cid, index) => ({ cid, telegramUrl: chapter.telegramPages?.[index] ?? null }))),
          chapterIDs,
        );
        if (cleanupTransfer) cleanupTransfers.push(cleanupTransfer);
      }
      try {
        request.targetType === "MANGA" ? await this.deleteManga(userID, String(request.targetID)) : await this.deleteChapter(userID, String(request.targetID));
      } catch (error) {
        if (cleanupTransfers.length) await GroupStorageTransferModel.deleteMany({ _id: { $in: cleanupTransfers.map((transfer) => transfer._id) } });
        throw error;
      }
    }
    await DeletionRequestModel.updateOne({ _id: request._id, status: "PENDING" }, { $set: { status: approve ? "APPROVED" : "REJECTED", reviewedBy: userID, reviewedAt: new Date(), reviewNote: note?.trim() || null } });
    return this.serializeDeletionRequest(String(request._id));
  }
  static async getDashboard(userID: string) {
    await requireAdmin(userID);

    const [users, groups, mangas, popularShopItems] = await Promise.all([
      UserModel.countDocuments(),
      GroupModel.countDocuments(),
      MangaModel.countDocuments(),
      UserWalletModel.aggregate<{ _id: string; buyers: number }>([
        { $unwind: "$ownedItemIds" },
        { $group: { _id: "$ownedItemIds", buyers: { $sum: 1 } } },
        { $sort: { buyers: -1, _id: 1 } },
        { $limit: 10 },
      ]),
    ]);

    return {
      users,
      groups,
      mangas,
      popularShopItems: popularShopItems.map(({ _id, buyers }) => ({ itemId: _id, buyers })),
    };
  }

  static async getGroups(userID: string) {
    await requireAdmin(userID);
    const groups = await GroupModel.find().sort({ name: 1 }).populate("ownerID", "name username").lean();
    return groups.map(serializeGroup);
  }

  static async getMangas(userID: string) {
    await requireAdmin(userID);
    const mangas = await MangaModel.find().select("title description mangaka aliases genders demographics trackers mangaCover mangaCoverID isAdult").sort({ title: 1 }).lean();
    return mangas.map((manga) => ({
      id: String(manga._id), title: manga.title, description: manga.description,
      mangaka: manga.mangaka, aliases: manga.aliases ?? [], genders: manga.genders ?? [],
      demographics: manga.demographics ?? [], trackers: manga.trackers ?? {}, mangaCover: manga.mangaCover ?? "",
      mangaCoverID: manga.mangaCoverID ? String(manga.mangaCoverID) : null, isAdult: manga.isAdult === true,
    }));
  }

  static async updateGroup(userID: string, rawID: string, name: string, description: string) {
    await requireAdmin(userID);
    if (!Types.ObjectId.isValid(rawID)) throw graphQLError("Grupo inválido.", "BAD_USER_INPUT");
    const data = GroupValidation.updateGroup({ name, description });
    const group = await GroupModel.findByIdAndUpdate(rawID, { $set: data }, { new: true, runValidators: true }).populate("ownerID", "name username").lean();
    if (!group) throw graphQLError("Grupo não encontrado.", "NOT_FOUND");
    return serializeGroup(group);
  }

  static async setGroupSuspended(userID: string, rawID: string, suspended: boolean) {
    await requireAdmin(userID);
    if (!Types.ObjectId.isValid(rawID)) throw graphQLError("Grupo inválido.", "BAD_USER_INPUT");
    const group = await GroupModel.findByIdAndUpdate(rawID, { $set: { suspended } }, { new: true }).populate("ownerID", "name username").lean();
    if (!group) throw graphQLError("Grupo não encontrado.", "NOT_FOUND");
    return serializeGroup(group);
  }

  static async deleteGroup(userID: string, rawID: string) {
    await requireAdmin(userID);
    if (!Types.ObjectId.isValid(rawID)) throw graphQLError("Grupo inválido.", "BAD_USER_INPUT");
    const groupID = new Types.ObjectId(rawID);
    const group = await GroupModel.findById(groupID).select("_id groupImageID").lean();
    if (!group) throw graphQLError("Grupo não encontrado.", "NOT_FOUND");

    const chapters = await ChapterModel.find({ group: groupID }).select("_id telegramPages").lean();
    await removeTelegramPages(chapters.flatMap((chapter) => chapter.telegramPages ?? []));
    const chapterIDs = chapters.map((chapter) => chapter._id);
    const comments = chapterIDs.length ? await CommentModel.find({ chapter: { $in: chapterIDs } }).select("_id").lean() : [];
    const commentIDs = comments.map((comment) => comment._id);

    await Promise.all([
      ChapterModel.deleteMany({ group: groupID }),
      chapterIDs.length ? ChapterReactionModel.deleteMany({ chapter: { $in: chapterIDs } }) : Promise.resolve(),
      chapterIDs.length ? ChapterReadSessionModel.deleteMany({ chapter: { $in: chapterIDs } }) : Promise.resolve(),
      chapterIDs.length ? ChapterReadingProgressModel.deleteMany({ chapter: { $in: chapterIDs } }) : Promise.resolve(),
      chapterIDs.length ? UserChapterReadModel.deleteMany({ chapter: { $in: chapterIDs } }) : Promise.resolve(),
      chapterIDs.length ? CommentModel.deleteMany({ chapter: { $in: chapterIDs } }) : Promise.resolve(),
      commentIDs.length ? CommentLikeModel.deleteMany({ comment: { $in: commentIDs } }) : Promise.resolve(),
      GroupMangaModel.deleteMany({ group: groupID }),
      GroupTeamMemberModel.deleteMany({ group: groupID }),
      GroupFollowModel.deleteMany({ group: groupID }),
      GroupClaimModel.deleteMany({ group: groupID }),
      MangaChangeRequestModel.deleteMany({ group: groupID }),
      DeletionRequestModel.deleteMany({ group: groupID }),
      GroupStorageTransferModel.deleteMany({ group: groupID }),
      GroupModel.deleteOne({ _id: groupID }),
    ]);
    if (group.groupImageID) await MediaService.orphanAndDelete(group.groupImageID, "GROUP", groupID);
    return true;
  }

  static async deleteChapter(userID: string, rawID: string) {
    await requireAdmin(userID);
    if (!Types.ObjectId.isValid(rawID)) throw graphQLError("Capítulo inválido.", "BAD_USER_INPUT");
    const chapterID = new Types.ObjectId(rawID);
    const chapter = await ChapterModel.findById(chapterID).select("_id telegramPages").lean();
    if (!chapter) throw graphQLError("Capítulo não encontrado.", "NOT_FOUND");
    const comments = await CommentModel.find({ chapter: chapterID }).select("_id").lean();
    const commentIDs = comments.map((comment) => comment._id);
    await removeTelegramPages(chapter.telegramPages ?? []);
    await Promise.all([
      ChapterModel.deleteOne({ _id: chapterID }),
      ChapterReactionModel.deleteMany({ chapter: chapterID }),
      ChapterReadSessionModel.deleteMany({ chapter: chapterID }),
      ChapterReadingProgressModel.deleteMany({ chapter: chapterID }),
      UserChapterReadModel.deleteMany({ chapter: chapterID }),
      CommentModel.deleteMany({ chapter: chapterID }),
      commentIDs.length ? CommentLikeModel.deleteMany({ comment: { $in: commentIDs } }) : Promise.resolve(),
    ]);
    return true;
  }

  static async deleteManga(userID: string, rawID: string) {
    await requireAdmin(userID);
    if (!Types.ObjectId.isValid(rawID)) throw graphQLError("Obra inválida.", "BAD_USER_INPUT");
    const mangaID = new Types.ObjectId(rawID);
    if (!await MangaModel.exists({ _id: mangaID })) throw graphQLError("Obra não encontrada.", "NOT_FOUND");
    const chapters = await ChapterModel.find({ manga: mangaID }).select("_id telegramPages").lean();
    const chapterIDs = chapters.map((chapter) => chapter._id);
    const comments = chapterIDs.length ? await CommentModel.find({ chapter: { $in: chapterIDs } }).select("_id").lean() : [];
    const commentIDs = comments.map((comment) => comment._id);
    await removeTelegramPages(chapters.flatMap((chapter) => chapter.telegramPages ?? []));
    await Promise.all([
      MangaModel.deleteOne({ _id: mangaID }),
      GroupMangaModel.deleteMany({ manga: mangaID }),
      MangaLibraryEntryModel.deleteMany({ manga: mangaID }),
      MangaChangeRequestModel.deleteMany({ manga: mangaID }),
      chapterIDs.length ? ChapterModel.deleteMany({ _id: { $in: chapterIDs } }) : Promise.resolve(),
      chapterIDs.length ? ChapterReactionModel.deleteMany({ chapter: { $in: chapterIDs } }) : Promise.resolve(),
      chapterIDs.length ? ChapterReadSessionModel.deleteMany({ chapter: { $in: chapterIDs } }) : Promise.resolve(),
      chapterIDs.length ? ChapterReadingProgressModel.deleteMany({ chapter: { $in: chapterIDs } }) : Promise.resolve(),
      chapterIDs.length ? UserChapterReadModel.deleteMany({ chapter: { $in: chapterIDs } }) : Promise.resolve(),
      chapterIDs.length ? CommentModel.deleteMany({ chapter: { $in: chapterIDs } }) : Promise.resolve(),
      commentIDs.length ? CommentLikeModel.deleteMany({ comment: { $in: commentIDs } }) : Promise.resolve(),
    ]);
    return true;
  }
}

export { AdminService };
