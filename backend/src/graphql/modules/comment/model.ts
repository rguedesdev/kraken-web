import { Schema, Types } from "mongoose";

import { KrakenDB } from "../../../plugins/mongoose";

interface IComment {
  chapter: Types.ObjectId;
  author: Types.ObjectId;
  parentComment?: Types.ObjectId | null;
  content: string;
  editedAt?: Date | null;
  deletedAt?: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

interface ICommentLike {
  comment: Types.ObjectId;
  user: Types.ObjectId;
  createdAt: Date;
}

interface ICommentReaction {
  comment: Types.ObjectId;
  user: Types.ObjectId;
  reaction: "LIKE" | "DISLIKE";
  createdAt: Date;
}

interface ICommentSupport {
  comment: Types.ObjectId;
  sender: Types.ObjectId;
  recipient: Types.ObjectId;
  kind: "POINTS" | "ASSET";
  amount: number;
  asset?: string | null;
  idempotencyKey: string;
  externalTransactionId?: string | null;
  createdAt: Date;
}

const commentSchema = new Schema<IComment>(
  {
    chapter: {
      type: Schema.Types.ObjectId,
      ref: "Chapter",
      required: true,
      index: true,
    },
    author: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    parentComment: {
      type: Schema.Types.ObjectId,
      ref: "Comment",
      default: null,
      index: true,
    },
    content: {
      type: String,
      required: true,
      trim: true,
      minlength: 1,
      maxlength: 2000,
    },
    editedAt: {
      type: Date,
      default: null,
    },
    deletedAt: {
      type: Date,
      default: null,
    },
  },
  { timestamps: true },
);

// Main list, reply list and chapter isolation all use these indexes.
commentSchema.index({ chapter: 1, parentComment: 1, createdAt: -1 });
commentSchema.index({ parentComment: 1, createdAt: 1 });

const commentLikeSchema = new Schema<ICommentLike>(
  {
    comment: {
      type: Schema.Types.ObjectId,
      ref: "Comment",
      required: true,
      index: true,
    },
    user: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
  },
  { timestamps: { createdAt: true, updatedAt: false } },
);

// This is the final safeguard against duplicated likes, including concurrent requests.
commentLikeSchema.index({ user: 1, comment: 1 }, { unique: true });

const commentReactionSchema = new Schema<ICommentReaction>({
  comment: { type: Schema.Types.ObjectId, ref: "Comment", required: true, index: true },
  user: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
  reaction: { type: String, enum: ["LIKE", "DISLIKE"], required: true },
}, { timestamps: { createdAt: true, updatedAt: false } });
commentReactionSchema.index({ user: 1, comment: 1 }, { unique: true });

const commentSupportSchema = new Schema<ICommentSupport>({
  comment: { type: Schema.Types.ObjectId, ref: "Comment", required: true, immutable: true, index: true },
  sender: { type: Schema.Types.ObjectId, ref: "User", required: true, immutable: true },
  recipient: { type: Schema.Types.ObjectId, ref: "User", required: true, immutable: true },
  kind: { type: String, enum: ["POINTS", "ASSET"], required: true, immutable: true },
  amount: { type: Number, required: true, min: 0, immutable: true },
  asset: { type: String, default: null, immutable: true, trim: true },
  idempotencyKey: { type: String, required: true, immutable: true },
  externalTransactionId: { type: String, default: null, immutable: true },
  createdAt: { type: Date, required: true, immutable: true },
}, { versionKey: false });
commentSupportSchema.index({ sender: 1, idempotencyKey: 1 }, { unique: true });
commentSupportSchema.index({ comment: 1, kind: 1, asset: 1 });

const CommentModel = KrakenDB.model<IComment>("Comment", commentSchema);
const CommentLikeModel = KrakenDB.model<ICommentLike>(
  "CommentLike",
  commentLikeSchema,
);
const CommentReactionModel = KrakenDB.model<ICommentReaction>("CommentReaction", commentReactionSchema);
const CommentSupportModel = KrakenDB.model<ICommentSupport>("CommentSupport", commentSupportSchema);

export { CommentLikeModel, CommentModel, CommentReactionModel, CommentSupportModel };
