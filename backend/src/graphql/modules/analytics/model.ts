import { Schema, Types } from "mongoose";

import { KrakenDB } from "../../../plugins/mongoose";

interface IAnalyticsEvent {
  visitorID: string;
  sessionID: string;
  user?: Types.ObjectId | null;
  path: string;
  durationSeconds: number;
  createdAt: Date;
}

const analyticsEventSchema = new Schema<IAnalyticsEvent>(
  {
    visitorID: { type: String, required: true, index: true },
    sessionID: { type: String, required: true, index: true },
    user: { type: Schema.Types.ObjectId, ref: "User", default: null },
    path: { type: String, required: true, trim: true, maxlength: 300 },
    durationSeconds: { type: Number, required: true, min: 0, max: 86_400 },
  },
  { timestamps: { createdAt: true, updatedAt: false } },
);

analyticsEventSchema.index({ createdAt: -1 });
analyticsEventSchema.index({ visitorID: 1, createdAt: -1 });

const AnalyticsEventModel = KrakenDB.model<IAnalyticsEvent>("AnalyticsEvent", analyticsEventSchema);

export { AnalyticsEventModel };
