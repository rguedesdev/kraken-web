import { Schema, Types } from "mongoose";
import { KrakenDB } from "../../../plugins/mongoose";

interface IDeletionRequest {
  createdAt: Date;
  updatedAt: Date;
  targetType: "MANGA" | "CHAPTER";
  targetID: Types.ObjectId;
  manga: Types.ObjectId;
  chapter?: Types.ObjectId | null;
  group: Types.ObjectId;
  requester: Types.ObjectId;
  justification: string;
  status: "PENDING" | "APPROVED" | "REJECTED";
  reviewedBy?: Types.ObjectId | null;
  reviewedAt?: Date | null;
  reviewNote?: string | null;
}

const deletionRequestSchema = new Schema<IDeletionRequest>({
  targetType: { type: String, enum: ["MANGA", "CHAPTER"], required: true },
  targetID: { type: Schema.Types.ObjectId, required: true, index: true },
  manga: { type: Schema.Types.ObjectId, ref: "Manga", required: true, index: true },
  chapter: { type: Schema.Types.ObjectId, ref: "Chapter", default: null },
  group: { type: Schema.Types.ObjectId, ref: "Group", required: true, index: true },
  requester: { type: Schema.Types.ObjectId, ref: "User", required: true },
  justification: { type: String, required: true, trim: true, minlength: 10, maxlength: 2000 },
  status: { type: String, enum: ["PENDING", "APPROVED", "REJECTED"], default: "PENDING", index: true },
  reviewedBy: { type: Schema.Types.ObjectId, ref: "User", default: null },
  reviewedAt: { type: Date, default: null },
  reviewNote: { type: String, default: null, trim: true, maxlength: 1000 },
}, { timestamps: true });

deletionRequestSchema.index({ targetType: 1, targetID: 1, status: 1 }, { unique: true, partialFilterExpression: { status: "PENDING" } });

const DeletionRequestModel = KrakenDB.model<IDeletionRequest>("DeletionRequest", deletionRequestSchema);
export { DeletionRequestModel };
