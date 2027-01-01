import { Schema, Types } from "mongoose";

import { KrakenDB } from "../../../plugins/mongoose";

const twoFactorChallengeSchema = new Schema({
  userID: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
  purpose: { type: String, enum: ["SIGN_IN_2FA", "EMAIL_2FA_SETUP", "PASSWORD_RESET"], required: true },
  tokenHash: { type: String, required: true, unique: true },
  codeHash: { type: String, default: null },
  expiresAt: { type: Date, required: true },
  attempts: { type: Number, default: 0 },
  consumedAt: { type: Date, default: null },
}, { timestamps: true });

twoFactorChallengeSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

const TwoFactorChallengeModel = KrakenDB.model("TwoFactorChallenge", twoFactorChallengeSchema);

export { TwoFactorChallengeModel };
export type { Types };
