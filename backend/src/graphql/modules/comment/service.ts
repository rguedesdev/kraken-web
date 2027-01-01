import { Types, type PipelineStage } from "mongoose";

import { ChapterModel } from "../chapter/model";
import { graphQLError } from "../../errors";
import { MangaModel } from "../manga/model";
import { UserModel } from "../user/model";
import { CommentLikeModel, CommentModel, CommentReactionModel, CommentSupportModel } from "./model";
import { CommentValidation } from "./validation";
import NotificationService from "../notification/service";
import { WalletService } from "../wallet/service";
import { FinanceService } from "../finance/service";

type CommentSort = "NEWEST" | "OLDEST" | "MOST_LIKED";

const recentCommentsByUser = new Map<string, number[]>();

function mangaSlug(title: string) {
  return title.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase()
    .replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "") || "manga";
}

function requireUser(userId?: string) {
  if (!userId) throw new Error("Faça login para participar dos comentários.");
  CommentValidation.id(userId, "Usuário");
  return userId;
}

function enforceCreateRateLimit(userId: string) {
  const now = Date.now();
  const windowStart = now - 60_000;
  const recent = (recentCommentsByUser.get(userId) ?? []).filter(
    (timestamp) => timestamp > windowStart,
  );

  if (recent.length >= 10) {
    throw new Error("Você publicou muitos comentários. Aguarde um minuto e tente novamente.");
  }

  recent.push(now);
  recentCommentsByUser.set(userId, recent);
}

function normalizeComment(document: any) {
  const createdAt = new Date(document.createdAt);
  const updatedAt = new Date(document.updatedAt);
  const assetTotals = new Map<string, number>();
  let pointsReceived = 0;
  for (const support of document.supports ?? []) {
    if (support.kind === "POINTS") pointsReceived += Number(support.amount ?? 0);
    if (support.kind === "ASSET" && support.asset) assetTotals.set(support.asset, (assetTotals.get(support.asset) ?? 0) + Number(support.amount ?? 0));
  }

  return {
    id: document._id.toString(),
    content: document.deletedAt ? "" : document.content,
    author: {
      id: document.author._id.toString(),
      name: document.author.name,
      username: document.author.username,
      profilePicture: document.author.profilePicture || null,
      profilePictureID: document.author.profilePictureID?.toString() ?? null,
    },
    parentCommentId: document.parentComment?.toString() ?? null,
    createdAt: createdAt.toISOString(),
    updatedAt: updatedAt.toISOString(),
    edited: Boolean(document.editedAt) && !document.deletedAt,
    deleted: Boolean(document.deletedAt),
    likeCount: Number(document.likeCount ?? 0),
    dislikeCount: Number(document.dislikeCount ?? 0),
    likedByMe: Boolean(document.likedByMe),
    myReaction: document.myReaction ?? (document.likedByMe ? "LIKE" : null),
    replyCount: Number(document.replyCount ?? 0),
    pointsReceived,
    digitalAssetTips: [...assetTotals.entries()].map(([asset, amount]) => ({ asset, amount })),
  };
}

function serializeSupport(support: any) {
  return {
    id: support._id.toString(),
    kind: support.kind,
    amount: Number(support.amount),
    asset: support.asset ?? null,
    createdAt: new Date(support.createdAt).toISOString(),
  };
}

function enrichmentStages(currentUserId?: string): PipelineStage[] {
  const userObjectId = currentUserId ? new Types.ObjectId(currentUserId) : null;

  return [
    {
      $lookup: {
        from: CommentLikeModel.collection.name,
        localField: "_id",
        foreignField: "comment",
        as: "likes",
      },
    },
    {
      $lookup: {
        from: CommentSupportModel.collection.name,
        localField: "_id",
        foreignField: "comment",
        pipeline: [{ $project: { kind: 1, amount: 1, asset: 1 } }],
        as: "supports",
      },
    },
    {
      $lookup: {
        from: CommentReactionModel.collection.name,
        localField: "_id",
        foreignField: "comment",
        as: "reactions",
      },
    },
    {
      $lookup: {
        from: CommentModel.collection.name,
        let: { commentId: "$_id" },
        pipeline: [
          { $match: { $expr: { $eq: ["$parentComment", "$$commentId"] } } },
          { $count: "count" },
        ],
        as: "replyStats",
      },
    },
    {
      $lookup: {
        from: UserModel.collection.name,
        localField: "author",
        foreignField: "_id",
        pipeline: [{ $project: { name: 1, username: 1, profilePicture: 1, profilePictureID: 1 } }],
        as: "author",
      },
    },
    { $unwind: "$author" },
    {
      $addFields: {
        likeCount: {
          $size: {
            $setUnion: [
              "$likes.user",
              { $map: { input: { $filter: { input: "$reactions", as: "reaction", cond: { $eq: ["$$reaction.reaction", "LIKE"] } } }, as: "reaction", in: "$$reaction.user" } },
            ],
          },
        },
        dislikeCount: {
          $size: { $map: { input: { $filter: { input: "$reactions", as: "reaction", cond: { $eq: ["$$reaction.reaction", "DISLIKE"] } } }, as: "reaction", in: "$$reaction.user" } },
        },
        replyCount: {
          $ifNull: [{ $arrayElemAt: ["$replyStats.count", 0] }, 0],
        },
        likedByMe: userObjectId
          ? { $or: [{ $in: [userObjectId, "$likes.user"] }, { $in: [userObjectId, { $map: { input: { $filter: { input: "$reactions", as: "reaction", cond: { $eq: ["$$reaction.reaction", "LIKE"] } } }, as: "reaction", in: "$$reaction.user" } }] }] }
          : false,
        myReaction: userObjectId
          ? { $let: { vars: { mine: { $arrayElemAt: [{ $filter: { input: "$reactions", as: "reaction", cond: { $eq: ["$$reaction.user", userObjectId] } } }, 0] } }, in: { $ifNull: ["$$mine.reaction", { $cond: [{ $in: [userObjectId, "$likes.user"] }, "LIKE", null] }] } } }
          : null,
      },
    },
    { $project: { likes: 0, replyStats: 0 } },
  ];
}

async function getCommentById(commentId: string, currentUserId?: string) {
  const [comment] = await CommentModel.aggregate([
    { $match: { _id: new Types.ObjectId(commentId) } },
    ...enrichmentStages(currentUserId),
  ]);

  if (!comment) throw new Error("Comentário não encontrado.");
  return normalizeComment(comment);
}

class CommentService {
  static async getById(commentId: string, currentUserId?: string) {
    CommentValidation.id(commentId, "Comentário");
    const comment = await CommentModel.findById(commentId).select("parentComment").lean();
    if (!comment) throw new Error("Comentário não encontrado.");
    return getCommentById((comment.parentComment ?? comment._id).toString(), currentUserId);
  }

  static async listChapterComments(
    chapterId: string,
    sort: CommentSort,
    offset: number,
    limit: number,
    currentUserId?: string,
  ) {
    CommentValidation.id(chapterId, "Capítulo");
    CommentValidation.pagination(offset, limit);

    const chapterObjectId = new Types.ObjectId(chapterId);
    const match = { chapter: chapterObjectId, parentComment: null };
    const validSort: CommentSort = ["NEWEST", "OLDEST", "MOST_LIKED"].includes(sort)
      ? sort
      : "NEWEST";
    const sortStage: Record<string, 1 | -1> =
      validSort === "OLDEST"
        ? { createdAt: 1 as const, _id: 1 as const }
        : validSort === "MOST_LIKED"
          ? { likeCount: -1 as const, createdAt: -1 as const, _id: -1 as const }
          : { createdAt: -1 as const, _id: -1 as const };

    const [documents, totalCount] = await Promise.all([
      CommentModel.aggregate([
        { $match: match },
        ...enrichmentStages(currentUserId),
        { $sort: sortStage },
        { $skip: offset },
        { $limit: limit + 1 },
      ]),
      CommentModel.countDocuments(match),
    ]);

    const hasMore = documents.length > limit;
    const items = documents.slice(0, limit).map(normalizeComment);
    return {
      items,
      totalCount,
      nextOffset: hasMore ? offset + items.length : null,
    };
  }

  static async listReplies(
    commentId: string,
    offset: number,
    limit: number,
    currentUserId?: string,
  ) {
    CommentValidation.id(commentId, "Comentário");
    CommentValidation.pagination(offset, limit);
    const parentComment = new Types.ObjectId(commentId);
    const match = { parentComment };

    const [documents, totalCount] = await Promise.all([
      CommentModel.aggregate([
        { $match: match },
        ...enrichmentStages(currentUserId),
        { $sort: { createdAt: 1, _id: 1 } },
        { $skip: offset },
        { $limit: limit + 1 },
      ]),
      CommentModel.countDocuments(match),
    ]);

    const hasMore = documents.length > limit;
    const items = documents.slice(0, limit).map(normalizeComment);
    return {
      items,
      totalCount,
      nextOffset: hasMore ? offset + items.length : null,
    };
  }

  static async create(
    chapterId: string,
    contentValue: unknown,
    parentCommentId: string | undefined,
    currentUserId?: string,
  ) {
    const userId = requireUser(currentUserId);
    CommentValidation.id(chapterId, "Capítulo");
    const content = CommentValidation.content(contentValue);

    const chapter = await ChapterModel.findById(chapterId).select("manga").lean();
    if (!chapter) throw new Error("O capítulo informado não existe.");

    let normalizedParentId: Types.ObjectId | null = null;
    let parentAuthor: Types.ObjectId | null = null;
    if (parentCommentId) {
      CommentValidation.id(parentCommentId, "Comentário pai");
      const parent = await CommentModel.findById(parentCommentId)
        .select("chapter parentComment author")
        .lean();

      if (!parent || parent.chapter.toString() !== chapterId) {
        throw new Error("O comentário respondido não pertence a este capítulo.");
      }

      // Preserve the actual parent so replies can form nested branches.
      normalizedParentId = parent._id;
      parentAuthor = parent.author;
    }

    enforceCreateRateLimit(userId);
    const comment = await CommentModel.create({
      chapter: chapterId,
      author: userId,
      parentComment: normalizedParentId,
      content,
    });

    if (parentAuthor) {
      await NotificationService.create({
        user: parentAuthor,
        type: "COMMENT_REPLY",
        title: "Nova resposta no seu comentário",
        message: content.length > 140 ? `${content.slice(0, 137)}...` : content,
        href: `/title/${mangaSlug((await MangaModel.findById(chapter.manga).select("title").lean())?.title ?? "manga")}/${chapterId}?parentCommentId=${normalizedParentId}&replyCommentId=${comment._id}#comment-${comment._id}`,
        dedupeKey: `comment-reply:${comment._id}`,
      }, userId);
    }

    return getCommentById(comment._id.toString(), userId);
  }

  static async edit(commentId: string, contentValue: unknown, currentUserId?: string) {
    const userId = requireUser(currentUserId);
    CommentValidation.id(commentId, "Comentário");
    const content = CommentValidation.content(contentValue);

    const comment = await CommentModel.findOneAndUpdate(
      { _id: commentId, author: userId, deletedAt: null },
      { $set: { content, editedAt: new Date() } },
      { returnDocument: "after" },
    );

    if (!comment) {
      throw new Error("Comentário não encontrado ou você não pode editá-lo.");
    }
    return getCommentById(commentId, userId);
  }

  static async delete(commentId: string, currentUserId?: string) {
    const userId = requireUser(currentUserId);
    CommentValidation.id(commentId, "Comentário");

    const comment = await CommentModel.findOne({
      _id: commentId,
      author: userId,
      deletedAt: null,
    });
    if (!comment) throw new Error("Comentário não encontrado.");

    const replyCount = await CommentModel.countDocuments({ parentComment: comment._id });
    if (!comment.parentComment && replyCount > 0) {
      await CommentModel.updateOne(
        { _id: comment._id, author: userId, deletedAt: null },
        { $set: { deletedAt: new Date() } },
      );
    } else {
      await Promise.all([
        CommentModel.deleteOne({ _id: comment._id, author: userId, deletedAt: null }),
        CommentLikeModel.deleteMany({ comment: comment._id }),
      ]);
      // Return a stable tombstone so the client can update without a full refetch.
      return {
        id: commentId,
        content: "",
        author: { id: userId, name: "Usuário", username: "", profilePicture: null },
        parentCommentId: comment.parentComment?.toString() ?? null,
        createdAt: comment.createdAt.toISOString(),
        updatedAt: new Date().toISOString(),
        edited: false,
        deleted: true,
        likeCount: 0,
        dislikeCount: 0,
        likedByMe: false,
        myReaction: null,
        replyCount: 0,
        pointsReceived: 0,
        digitalAssetTips: [],
      };
    }

    await CommentLikeModel.deleteMany({ comment: comment._id });
    return getCommentById(commentId, userId);
  }

  static async toggleLike(commentId: string, currentUserId?: string) {
    const userId = requireUser(currentUserId);
    CommentValidation.id(commentId, "Comentário");

    const comment = await CommentModel.findOne({ _id: commentId, deletedAt: null })
      .select("_id")
      .lean();
    if (!comment) throw new Error("Comentário não encontrado.");

    const removed = await CommentLikeModel.findOneAndDelete({
      comment: commentId,
      user: userId,
    });
    let liked = false;

    if (!removed) {
      try {
        await CommentLikeModel.create({ comment: commentId, user: userId });
        liked = true;
      } catch (error: any) {
        if (error?.code !== 11000) throw error;
        liked = true;
      }
    }

    const likeCount = await CommentLikeModel.countDocuments({ comment: commentId });
    return { commentId, liked, likeCount };
  }

  static async setReaction(commentId: string, reaction: "LIKE" | "DISLIKE" | null, currentUserId?: string) {
    const userId = requireUser(currentUserId);
    CommentValidation.id(commentId, "Comentário");
    const comment = await CommentModel.findOne({ _id: commentId, deletedAt: null }).select("_id").lean();
    if (!comment) throw new Error("Comentário não encontrado.");
    const filter = { comment: commentId, user: userId };
    if (reaction) {
      await CommentReactionModel.updateOne(filter, { $set: { reaction } }, { upsert: true });
      await CommentLikeModel.deleteOne(filter);
    } else {
      await CommentReactionModel.deleteOne(filter);
      await CommentLikeModel.deleteOne(filter);
    }
    const [likeCount, dislikeCount, mine] = await Promise.all([
      CommentReactionModel.countDocuments({ comment: commentId, reaction: "LIKE" }),
      CommentReactionModel.countDocuments({ comment: commentId, reaction: "DISLIKE" }),
      reaction ? CommentReactionModel.findOne(filter).select("reaction").lean() : null,
    ]);
    return { likeCount, dislikeCount, myReaction: mine?.reaction ?? null };
  }

  static async sendPoints(commentId: string, amount: number, idempotencyKey: string, currentUserId?: string) {
    const userId = requireUser(currentUserId);
    CommentValidation.id(commentId, "Comentário");
    const comment = await CommentModel.findOne({ _id: commentId, deletedAt: null }).select("author").lean();
    if (!comment) throw new Error("Comentário não encontrado.");
    if (comment.author.toString() === userId) throw graphQLError("Você não pode enviar Otaku Points para o próprio comentário.", "BAD_USER_INPUT");
    const existing = await CommentSupportModel.findOne({ sender: userId, idempotencyKey }).lean();
    if (existing) return serializeSupport(existing);
    const [senderWallet, recipientWallet] = await Promise.all([
      WalletService.getWallet(userId),
      WalletService.getWallet(comment.author.toString()),
    ]);
    await Promise.all([
      FinanceService.initializePointsAccount(userId, senderWallet.balance),
      FinanceService.initializePointsAccount(comment.author.toString(), recipientWallet.balance),
    ]);
    await WalletService.transferPoints(userId, comment.author.toString(), amount, commentId, idempotencyKey);
    const financeTransfer = await FinanceService.recordPointsTransfer(userId, comment.author.toString(), amount, idempotencyKey, commentId);
    try {
      const support = await CommentSupportModel.create({ comment: commentId, sender: userId, recipient: comment.author, kind: "POINTS", amount, asset: null, idempotencyKey, externalTransactionId: financeTransfer.id, createdAt: new Date() });
      return serializeSupport(support);
    } catch (error: any) {
      if (error?.code !== 11000) throw error;
      const support = await CommentSupportModel.findOne({ sender: userId, idempotencyKey }).lean();
      if (!support) throw error;
      return serializeSupport(support);
    }
  }

  static async sendAsset(commentId: string, asset: string, amount: string, idempotencyKey: string, currentUserId?: string) {
    const userId = requireUser(currentUserId);
    CommentValidation.id(commentId, "Comentário");
    const comment = await CommentModel.findOne({ _id: commentId, deletedAt: null }).select("author").lean();
    if (!comment) throw new Error("Comentário não encontrado.");
    if (comment.author.toString() === userId) throw graphQLError("Você não pode enviar ativos para o próprio comentário.", "BAD_USER_INPUT");
    const existing = await CommentSupportModel.findOne({ sender: userId, idempotencyKey }).lean();
    if (existing) return serializeSupport(existing);
    const transfer = await FinanceService.transferToUser(userId, comment.author.toString(), asset, amount, idempotencyKey, commentId);
    try {
      const support = await CommentSupportModel.create({ comment: commentId, sender: userId, recipient: comment.author, kind: "ASSET", amount: Number(transfer.amount), asset: transfer.asset, idempotencyKey, externalTransactionId: transfer.id, createdAt: new Date() });
      return serializeSupport(support);
    } catch (error: any) {
      if (error?.code !== 11000) throw error;
      const support = await CommentSupportModel.findOne({ sender: userId, idempotencyKey }).lean();
      if (!support) throw error;
      return serializeSupport(support);
    }
  }
}

export default CommentService;
