import { Schema, Types } from "mongoose";

import { KrakenDB } from "../../../plugins/mongoose";

const NOTIFICATION_TYPES = ["COMMENT_REPLY", "LIBRARY_CHAPTER", "GROUP_CLAIM_APPROVED", "GROUP_CLAIM_REJECTED"] as const;
type NotificationType = (typeof NOTIFICATION_TYPES)[number];

interface INotification {
  user: Types.ObjectId;
  type: NotificationType;
  title: string;
  message: string;
  href: string;
  dedupeKey: string;
  readAt?: Date | null;
}

const notificationSchema = new Schema<INotification>(
  {
    user: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    type: { type: String, enum: NOTIFICATION_TYPES, required: true },
    title: { type: String, required: true, trim: true, maxlength: 160 },
    message: { type: String, required: true, trim: true, maxlength: 500 },
    href: { type: String, required: true, trim: true, maxlength: 500 },
    dedupeKey: { type: String, required: true, trim: true },
    readAt: { type: Date, default: null },
  },
  { timestamps: true },
);

notificationSchema.index({ user: 1, createdAt: -1 });
notificationSchema.index({ user: 1, readAt: 1, createdAt: -1 });
notificationSchema.index({ user: 1, dedupeKey: 1 }, { unique: true });

const NotificationModel = KrakenDB.model<INotification>("Notification", notificationSchema);

export { NotificationModel, NOTIFICATION_TYPES };
export type { NotificationType };
