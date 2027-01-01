import { Schema, Types } from "mongoose";

import { FinanceDB } from "../../../plugins/finance-db";

const FINANCE_ASSETS = ["OTK", "BER", "ZEN", "WLG", "DLC", "JNY", "JWL", "DBD", "PKD"] as const;
type FinanceAssetSymbol = (typeof FINANCE_ASSETS)[number];

interface IFinanceAsset {
  symbol: FinanceAssetSymbol;
  name: string;
  maxSupplyUnits: number;
  totalSupplyUnits: number;
  priceMicros: number;
  pairPriceMicros: number;
  revision: number;
}

interface IFinanceAccount {
  accountId: string;
  user?: Types.ObjectId | null;
  asset: FinanceAssetSymbol;
  balanceUnits: number;
  revision: number;
}

interface IFinancePosting {
  accountId: string;
  asset: FinanceAssetSymbol;
  units: number;
}

interface IFinanceLedgerEntry {
  sequence: number;
  entryId: string;
  idempotencyKey: string;
  user: Types.ObjectId;
  type: "MINT" | "SWAP" | "TRANSFER";
  asset: FinanceAssetSymbol;
  amountUnits: number;
  quoteAsset: FinanceAssetSymbol;
  quoteUnits: number;
  priceMicros: number;
  postings: IFinancePosting[];
  previousHash: string;
  hash: string;
  createdAt: Date;
  transactionKind: "REAL_PAYMENT" | "INTERNAL_SWAP";
  feeRateBps: number;
  feeAmount: number;
  feeCurrency: string;
  providerFeeRateBps: number;
  providerFeeAmount: number;
  providerFeeCurrency: string;
  paymentProvider: "NONE" | "STRIPE" | "SIMULATED" | "OTAKUPAY" | "OTASWAP";
  providerTransactionId?: string | null;
  referenceType?: string | null;
  referenceId?: string | null;
}

interface IFinanceIdempotency {
  key: string;
  user: Types.ObjectId;
  entryId: string;
  createdAt: Date;
}

interface IFinanceSequence {
  key: "ledger";
  value: number;
  lastHash: string;
}

interface IFinancePriceSnapshot {
  asset: FinanceAssetSymbol;
  priceMicros: number;
  sequence: number;
  createdAt: Date;
}

interface IFinancePointsAccount {
  accountId: string;
  user: Types.ObjectId;
  balanceUnits: number;
  revision: number;
}

interface IFinancePointsLedgerEntry {
  sequence: number;
  entryId: string;
  idempotencyKey: string;
  kind: "TRANSFER" | "CREDIT" | "DEBIT";
  sender?: Types.ObjectId | null;
  recipient?: Types.ObjectId | null;
  user?: Types.ObjectId | null;
  amountUnits: number;
  referenceType: string;
  referenceId: string;
  previousHash: string;
  hash: string;
  createdAt: Date;
}

const assetSchema = new Schema<IFinanceAsset>({
  symbol: { type: String, enum: FINANCE_ASSETS, required: true, unique: true },
  name: { type: String, required: true, trim: true },
  maxSupplyUnits: { type: Number, required: true, min: 0 },
  totalSupplyUnits: { type: Number, required: true, min: 0, default: 0 },
  priceMicros: { type: Number, required: true, min: 0 },
  pairPriceMicros: { type: Number, required: true, min: 0, default: 0 },
  revision: { type: Number, required: true, min: 0, default: 0 },
}, { timestamps: true });

const accountSchema = new Schema<IFinanceAccount>({
  accountId: { type: String, required: true, unique: true, immutable: true },
  user: { type: Schema.Types.ObjectId, ref: "User", default: null, immutable: true },
  asset: { type: String, enum: FINANCE_ASSETS, required: true, immutable: true },
  balanceUnits: { type: Number, required: true, min: 0, default: 0 },
  revision: { type: Number, required: true, min: 0, default: 0 },
}, { timestamps: true });

const postingSchema = new Schema<IFinancePosting>({
  accountId: { type: String, required: true, immutable: true },
  asset: { type: String, enum: FINANCE_ASSETS, required: true, immutable: true },
  units: { type: Number, required: true, immutable: true },
}, { _id: false });

const ledgerSchema = new Schema<IFinanceLedgerEntry>({
  sequence: { type: Number, required: true, unique: true, immutable: true },
  entryId: { type: String, required: true, unique: true, immutable: true },
  idempotencyKey: { type: String, required: true, immutable: true },
  user: { type: Schema.Types.ObjectId, ref: "User", required: true, immutable: true },
  type: { type: String, enum: ["MINT", "SWAP", "TRANSFER"], required: true, immutable: true },
  asset: { type: String, enum: FINANCE_ASSETS, required: true, immutable: true },
  amountUnits: { type: Number, required: true, min: 0, immutable: true },
  quoteAsset: { type: String, enum: FINANCE_ASSETS, required: true, immutable: true },
  quoteUnits: { type: Number, required: true, min: 0, immutable: true },
  priceMicros: { type: Number, required: true, min: 0, immutable: true },
  postings: { type: [postingSchema], required: true, immutable: true },
  previousHash: { type: String, required: true, immutable: true },
  hash: { type: String, required: true, unique: true, immutable: true },
  createdAt: { type: Date, required: true, immutable: true },
  transactionKind: { type: String, enum: ["REAL_PAYMENT", "INTERNAL_SWAP"], required: true, immutable: true },
  feeRateBps: { type: Number, required: true, min: 0, immutable: true },
  feeAmount: { type: Number, required: true, min: 0, immutable: true },
  feeCurrency: { type: String, required: true, immutable: true },
  providerFeeRateBps: { type: Number, required: true, min: 0, immutable: true },
  providerFeeAmount: { type: Number, required: true, min: 0, immutable: true },
  providerFeeCurrency: { type: String, required: true, immutable: true },
  paymentProvider: { type: String, enum: ["NONE", "STRIPE", "SIMULATED", "OTAKUPAY", "OTASWAP"], required: true, immutable: true },
  providerTransactionId: { type: String, default: null, immutable: true, trim: true },
  referenceType: { type: String, default: null, immutable: true, trim: true },
  referenceId: { type: String, default: null, immutable: true, trim: true },
}, { versionKey: false });

const idempotencySchema = new Schema<IFinanceIdempotency>({
  key: { type: String, required: true, immutable: true },
  user: { type: Schema.Types.ObjectId, ref: "User", required: true, immutable: true },
  entryId: { type: String, required: true, immutable: true },
  createdAt: { type: Date, required: true, immutable: true },
}, { versionKey: false });
idempotencySchema.index({ key: 1, user: 1 }, { unique: true });

const sequenceSchema = new Schema<IFinanceSequence>({
  key: { type: String, enum: ["ledger"], required: true, unique: true },
  value: { type: Number, required: true, default: 0 },
  lastHash: { type: String, required: true, default: "GENESIS" },
}, { versionKey: false });

const priceSnapshotSchema = new Schema<IFinancePriceSnapshot>({
  asset: { type: String, enum: FINANCE_ASSETS, required: true, immutable: true },
  priceMicros: { type: Number, required: true, min: 0, immutable: true },
  sequence: { type: Number, required: true, immutable: true },
  createdAt: { type: Date, required: true, immutable: true },
}, { versionKey: false });
priceSnapshotSchema.index({ asset: 1, createdAt: 1 });

const pointsAccountSchema = new Schema<IFinancePointsAccount>({
  accountId: { type: String, required: true, unique: true, immutable: true },
  user: { type: Schema.Types.ObjectId, ref: "User", required: true, unique: true, immutable: true },
  balanceUnits: { type: Number, required: true, min: 0, default: 0 },
  revision: { type: Number, required: true, min: 0, default: 0 },
}, { timestamps: true });

const pointsLedgerSchema = new Schema<IFinancePointsLedgerEntry>({
  sequence: { type: Number, required: true, unique: true, immutable: true },
  entryId: { type: String, required: true, unique: true, immutable: true },
  idempotencyKey: { type: String, required: true, immutable: true },
  kind: { type: String, enum: ["TRANSFER", "CREDIT", "DEBIT"], required: true, immutable: true },
  sender: { type: Schema.Types.ObjectId, ref: "User", default: null, immutable: true },
  recipient: { type: Schema.Types.ObjectId, ref: "User", default: null, immutable: true },
  user: { type: Schema.Types.ObjectId, ref: "User", default: null, immutable: true },
  amountUnits: { type: Number, required: true, min: 1, immutable: true },
  referenceType: { type: String, required: true, immutable: true, trim: true },
  referenceId: { type: String, required: true, immutable: true, trim: true },
  previousHash: { type: String, required: true, immutable: true },
  hash: { type: String, required: true, unique: true, immutable: true },
  createdAt: { type: Date, required: true, immutable: true },
}, { versionKey: false });
pointsLedgerSchema.index({ sender: 1, idempotencyKey: 1 }, { unique: true, sparse: true });
pointsLedgerSchema.index({ user: 1, idempotencyKey: 1 }, { unique: true, sparse: true });

const pointsSequenceSchema = new Schema<{ key: "points"; value: number; lastHash: string }>({
  key: { type: String, enum: ["points"], required: true, unique: true },
  value: { type: Number, required: true, default: 0 },
  lastHash: { type: String, required: true, default: "GENESIS" },
}, { versionKey: false });

const FinanceAssetModel = FinanceDB.model<IFinanceAsset>("FinanceAsset", assetSchema);
const FinanceAccountModel = FinanceDB.model<IFinanceAccount>("FinanceAccount", accountSchema);
const FinanceLedgerModel = FinanceDB.model<IFinanceLedgerEntry>("FinanceLedgerEntry", ledgerSchema);
const FinanceIdempotencyModel = FinanceDB.model<IFinanceIdempotency>("FinanceIdempotency", idempotencySchema);
const FinanceSequenceModel = FinanceDB.model<IFinanceSequence>("FinanceSequence", sequenceSchema);
const FinancePriceSnapshotModel = FinanceDB.model<IFinancePriceSnapshot>("FinancePriceSnapshot", priceSnapshotSchema);
const FinancePointsAccountModel = FinanceDB.model<IFinancePointsAccount>("FinancePointsAccount", pointsAccountSchema);
const FinancePointsLedgerModel = FinanceDB.model<IFinancePointsLedgerEntry>("FinancePointsLedgerEntry", pointsLedgerSchema);
const FinancePointsSequenceModel = FinanceDB.model<{ key: "points"; value: number; lastHash: string }>("FinancePointsSequence", pointsSequenceSchema);

export { FINANCE_ASSETS, FinanceAccountModel, FinanceAssetModel, FinanceDB, FinanceIdempotencyModel, FinanceLedgerModel, FinancePointsAccountModel, FinancePointsLedgerModel, FinancePointsSequenceModel, FinancePriceSnapshotModel, FinanceSequenceModel };
export type { FinanceAssetSymbol, IFinanceAccount, IFinanceAsset, IFinanceLedgerEntry, IFinancePointsAccount, IFinancePointsLedgerEntry, IFinancePosting };
