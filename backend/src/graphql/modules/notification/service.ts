import { Types } from "mongoose";

import { NotificationModel } from "./model";

interface CreateNotificationInput {
  user: string | Types.ObjectId;
  type: "COMMENT_REPLY" | "LIBRARY_CHAPTER" | "GROUP_CLAIM_APPROVED" | "GROUP_CLAIM_REJECTED";
  title: string;
  message: string;
  href: string;
  dedupeKey: string;
}

class NotificationService {
  static async create(input: CreateNotificationInput, actorID?: string) {
    if (actorID && String(input.user) === actorID) return null;
    try {
      return await NotificationModel.create({ ...input, user: input.user });
    } catch (error: any) {
      if (error?.code === 11000) return null;
      console.error("Não foi possível criar a notificação:", error);
      return null;
    }
  }

  static async createMany(inputs: CreateNotificationInput[], actorID?: string) {
    const filtered = inputs.filter((input) => !actorID || String(input.user) !== actorID);
    if (!filtered.length) return;
    try {
      await NotificationModel.bulkWrite(filtered.map((input) => ({
        updateOne: {
          filter: { user: input.user, dedupeKey: input.dedupeKey },
          update: { $setOnInsert: { ...input, user: new Types.ObjectId(String(input.user)) } },
          upsert: true,
        },
      })));
    } catch (error) {
      console.error("Não foi possível criar as notificações:", error);
    }
  }

  static async list(userID: string, limit = 20) {
    const safeLimit = Math.min(Math.max(Math.trunc(limit || 20), 1), 50);
    return NotificationModel.find({ user: userID }).sort({ createdAt: -1 }).limit(safeLimit).lean();
  }

  static countUnread(userID: string) {
    return NotificationModel.countDocuments({ user: userID, readAt: null });
  }

  static async markRead(userID: string, notificationID: string) {
    if (!Types.ObjectId.isValid(notificationID)) return false;
    const result = await NotificationModel.updateOne(
      { _id: notificationID, user: userID, readAt: null },
      { $set: { readAt: new Date() } },
    );
    return result.matchedCount > 0;
  }

  static async markAllRead(userID: string) {
    const result = await NotificationModel.updateMany(
      { user: userID, readAt: null },
      { $set: { readAt: new Date() } },
    );
    return result.modifiedCount;
  }
}

export default NotificationService;
