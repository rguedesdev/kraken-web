import { KrakenDB } from "../../../plugins/mongoose";
import { Schema, Types } from "mongoose";

interface IStorageTransferItem {
  cid: string;
  telegramUrl?: string | null;
}

interface IGroupStorageTransfer {
  group: Types.ObjectId;
  fromOwner: Types.ObjectId;
  toOwner: Types.ObjectId;
  items: IStorageTransferItem[];
  status: "PENDING" | "CLEANUP_PENDING" | "COMPLETED";
  cleanupKind?: "GROUP" | "ITEMS";
  lastError?: string | null;
  createdAt: Date;
  updatedAt: Date;
  completedAt?: Date | null;
}

const storageTransferSchema = new Schema<IGroupStorageTransfer>(
  {
    group: { type: Schema.Types.ObjectId, ref: "Group", required: true, index: true },
    fromOwner: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    toOwner: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    items: [{ cid: { type: String, required: true }, telegramUrl: { type: String, default: null } }],
    status: { type: String, enum: ["PENDING", "CLEANUP_PENDING", "COMPLETED"], default: "PENDING", index: true },
    cleanupKind: { type: String, enum: ["GROUP", "ITEMS"], default: "GROUP" },
    lastError: { type: String, default: null },
    completedAt: { type: Date, default: null },
  },
  { timestamps: true },
);

storageTransferSchema.index({ group: 1, status: 1 });
storageTransferSchema.index({ toOwner: 1, status: 1 });
storageTransferSchema.index({ fromOwner: 1, status: 1 });

const GroupStorageTransferModel = KrakenDB.model<IGroupStorageTransfer>("GroupStorageTransfer", storageTransferSchema);

export { GroupStorageTransferModel };
export type { IGroupStorageTransfer, IStorageTransferItem };
