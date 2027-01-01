import { z } from "zod";
import { Types } from "mongoose";

import { graphQLError } from "../../errors";
import { ChapterModel } from "../chapter/model";
import { GroupStorageTransferModel, type IStorageTransferItem } from "./storage-transfer-model";

const transferErrorSchema = z.string().trim().max(1000).nullable().optional();

function idOf(value: unknown) { return String(value); }

async function retryTelegramCleanup(items: IStorageTransferItem[]) {
  const baseURL = process.env.TG_FILESTREAM_INTERNAL_URL?.replace(/\/$/, "");
  const token = process.env.TG_FILESTREAM_UPLOAD_TOKEN;
  if (!baseURL || !token) return null;
  const messageIDs = [...new Set(items.map((item) => {
    try {
      const parsed = new URL(item.telegramUrl ?? "");
      return parsed.pathname.match(/\/(?:stream|file|media|download)\/(\d+)(?:\/|$)/)?.[1]
        ?? parsed.searchParams.get("message_id")
        ?? parsed.searchParams.get("id")
        ?? parsed.pathname.match(/\/(\d+)(?:\/|$)/)?.[1]
        ?? null;
    } catch { return null; }
  }).filter((value): value is string => Boolean(value)))];
  for (const messageID of messageIDs) {
    try {
      const response = await fetch(`${baseURL}/api/delete/${messageID}`, {
        method: "DELETE",
        headers: { "X-Upload-Token": token },
        signal: AbortSignal.timeout(30_000),
      });
      if (!response.ok && response.status !== 404) return `O Telegram recusou a remoção da mensagem ${messageID} (HTTP ${response.status}).`;
    } catch (error) {
      return `Não foi possível remover a mensagem ${messageID} do Telegram: ${error instanceof Error ? error.message : "erro desconhecido"}.`;
    }
  }
  return null;
}

async function buildItems(groupID: Types.ObjectId) {
  const chapters = await ChapterModel.find({ group: groupID }).select("pages telegramPages").lean();
  const items = new Map<string, IStorageTransferItem>();
  for (const chapter of chapters) {
    for (const [index, cid] of (chapter.pages ?? []).entries()) {
      if (!cid || items.has(cid)) continue;
      items.set(cid, { cid, telegramUrl: chapter.telegramPages?.[index] ?? null });
    }
  }
  return [...items.values()];
}

async function getCleanupItems(transfer: any) {
  if (transfer.cleanupKind === "ITEMS") return transfer.items ?? [];
  const transferCids = new Set<string>((transfer.items ?? []).map((item: IStorageTransferItem) => item.cid));
  if (!transferCids.size) return [];
  const otherChapters = await ChapterModel.find({ group: { $ne: transfer.group } }).select("pages").lean();
  const shared = new Set(otherChapters.flatMap((chapter) => (chapter.pages ?? []).filter((cid) => transferCids.has(cid))));
  return (transfer.items ?? []).filter((item: IStorageTransferItem) => !shared.has(item.cid));
}

class GroupStorageTransferService {
  static async createForGroup(groupID: Types.ObjectId, fromOwner: Types.ObjectId, toOwner: Types.ObjectId) {
    const items = await buildItems(groupID);
    if (!items.length) return null;
    return GroupStorageTransferModel.create({ group: groupID, fromOwner, toOwner, items, status: "PENDING" });
  }

  static async createCleanupForItems(
    groupID: Types.ObjectId,
    ownerID: Types.ObjectId,
    items: IStorageTransferItem[],
    excludedChapterIDs: Types.ObjectId[] = [],
  ) {
    const uniqueItems = [...new Map(items.filter((item) => item.cid).map((item) => [item.cid, item])).values()];
    if (!uniqueItems.length) return null;
    const sharedChapters = await ChapterModel.find({
      ...(excludedChapterIDs.length ? { _id: { $nin: excludedChapterIDs } } : {}),
      pages: { $in: uniqueItems.map((item) => item.cid) },
    }).select("pages").lean();
    const shared = new Set(sharedChapters.flatMap((chapter) => chapter.pages ?? []));
    const removableItems = uniqueItems.filter((item) => !shared.has(item.cid));
    if (!removableItems.length) return null;
    return GroupStorageTransferModel.create({
      group: groupID,
      fromOwner: ownerID,
      toOwner: ownerID,
      items: removableItems,
      cleanupKind: "ITEMS",
      status: "CLEANUP_PENDING",
    });
  }

  static async listForUser(userID: string) {
    const transfers = await GroupStorageTransferModel.find({
      $or: [
        { toOwner: userID, status: "PENDING" },
        { fromOwner: userID, status: "CLEANUP_PENDING" },
      ],
    }).populate("group", "name").sort({ createdAt: 1 }).lean();
    return Promise.all(transfers.map(async (transfer) => ({
      ...transfer,
      id: idOf(transfer._id),
      groupID: idOf(transfer.group?._id ?? transfer.group),
      groupName: (transfer.group as any)?.name ?? "Grupo",
      direction: transfer.cleanupKind === "ITEMS" || idOf(transfer.toOwner) !== userID ? "CLEANUP" : "INCOMING",
      items: transfer.cleanupKind === "ITEMS" || idOf(transfer.toOwner) !== userID ? await getCleanupItems(transfer) : transfer.items,
    })));
  }

  static async finishIncoming(userID: string, transferID: string, error?: unknown) {
    const parsedError = transferErrorSchema.parse(error ?? null);
    const transfer = await GroupStorageTransferModel.findOne({ _id: transferID, toOwner: userID, status: "PENDING" });
    if (!transfer) throw graphQLError("Transferência de armazenamento não encontrada.", "NOT_FOUND");
    if (parsedError) {
      transfer.lastError = parsedError;
      await transfer.save();
      return transfer;
    }
    transfer.status = "CLEANUP_PENDING";
    transfer.lastError = null;
    await transfer.save();
    return transfer;
  }

  static async finishCleanup(userID: string, transferID: string, error?: unknown) {
    const parsedError = transferErrorSchema.parse(error ?? null);
    const transfer = await GroupStorageTransferModel.findOne({ _id: transferID, fromOwner: userID, status: "CLEANUP_PENDING" });
    if (!transfer) throw graphQLError("Limpeza de armazenamento não encontrada.", "NOT_FOUND");
    if (parsedError) {
      transfer.lastError = parsedError;
      await transfer.save();
      return transfer;
    }
    const telegramError = await retryTelegramCleanup(transfer.items ?? []);
    if (telegramError) {
      transfer.lastError = telegramError;
      await transfer.save();
      return transfer;
    }
    transfer.status = "COMPLETED";
    transfer.lastError = null;
    transfer.completedAt = new Date();
    await transfer.save();
    return transfer;
  }

}

export { GroupStorageTransferService };
