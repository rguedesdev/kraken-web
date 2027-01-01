import { createHmac, randomUUID } from "node:crypto";
import { Types } from "mongoose";

import { graphQLError } from "../../errors";
import { parseObjectID } from "../../validation";
import { UserModel } from "../user/model";
import {
  FINANCE_ASSETS,
  FinanceAccountModel,
  FinanceAssetModel,
  FinanceDB,
  FinanceIdempotencyModel,
  FinanceLedgerModel,
  FinancePointsAccountModel,
  FinancePointsLedgerModel,
  FinancePointsSequenceModel,
  FinancePriceSnapshotModel,
  FinanceSequenceModel,
  type FinanceAssetSymbol,
} from "./model";

const SCALE = 10_000;
const MAX_AMOUNT_UNITS = 1_000_000_000 * SCALE;
const GENESIS_HASH = "GENESIS";
const LEDGER_HMAC_SECRET = process.env.FINANCE_LEDGER_HMAC_SECRET;
const USD_BRL_RATE_URL = "https://economia.awesomeapi.com.br/json/last/USD-BRL";
const USD_BRL_FALLBACK_RATE = 5;
const USD_BRL_CACHE_TTL_MS = 60 * 1000;
const REAL_PAYMENT_FEE_BPS = 150;
const INTERNAL_SWAP_FEE_BPS = 50;
const STRIPE_PIX_FEE_BPS = 119;
const FINANCE_TREASURY_USER_ID = process.env.FINANCE_TREASURY_USER_ID?.trim();
const FINANCE_EXCHANGE_DISABLED_MESSAGE = "A exchange financeira está desativada nesta versão.";
let usdBrlRateCache = { value: USD_BRL_FALLBACK_RATE, fetchedAt: 0 };

const ASSET_SEEDS: Record<FinanceAssetSymbol, { name: string; maxSupplyUnits: number; priceMicros: number; pairPriceMicros: number }> = {
  OTK: { name: "OtaKoin", maxSupplyUnits: 1_000_000_000 * SCALE, priceMicros: 100_000, pairPriceMicros: 0 },
  BER: { name: "Berry", maxSupplyUnits: 500_000_000 * SCALE, priceMicros: 100_000, pairPriceMicros: 1_000_000 },
  ZEN: { name: "Zeni", maxSupplyUnits: 750_000_000 * SCALE, priceMicros: 100_000, pairPriceMicros: 1_000_000 },
  WLG: { name: "Woolong", maxSupplyUnits: 300_000_000 * SCALE, priceMicros: 100_000, pairPriceMicros: 1_000_000 },
  DLC: { name: "Dalc", maxSupplyUnits: 420_000_000 * SCALE, priceMicros: 100_000, pairPriceMicros: 1_000_000 },
  JNY: { name: "Jenny", maxSupplyUnits: 900_000_000 * SCALE, priceMicros: 100_000, pairPriceMicros: 1_000_000 },
  JWL: { name: "Jewel", maxSupplyUnits: 600_000_000 * SCALE, priceMicros: 100_000, pairPriceMicros: 1_000_000 },
  DBD: { name: "Double Dollar", maxSupplyUnits: 750_000_000 * SCALE, priceMicros: 100_000, pairPriceMicros: 1_000_000 },
  PKD: { name: "Pokedollar", maxSupplyUnits: 800_000_000 * SCALE, priceMicros: 100_000, pairPriceMicros: 1_000_000 },
};

type Direction = "BUY" | "SELL" | "TRANSFER";

async function getUsdBrlRate() {
  if (Date.now() - usdBrlRateCache.fetchedAt < USD_BRL_CACHE_TTL_MS) return usdBrlRateCache.value;
  try {
    const response = await fetch(USD_BRL_RATE_URL, { headers: { accept: "application/json" } });
    if (!response.ok) throw new Error(`USD/BRL rate request failed with ${response.status}`);
    const payload = await response.json() as { USDBRL?: { ask?: unknown; bid?: unknown } };
    const rate = Number(payload.USDBRL?.ask ?? payload.USDBRL?.bid);
    if (!Number.isFinite(rate) || rate <= 0) throw new Error("Invalid USD/BRL rate");
    usdBrlRateCache = { value: rate, fetchedAt: Date.now() };
    return rate;
  } catch {
    return usdBrlRateCache.value;
  }
}

function parseAmount(value: string) {
  const normalized = value.trim().replace(",", ".");
  if (!/^\d+(?:\.\d{1,4})?$/.test(normalized)) throw graphQLError("Quantidade inválida. Use até 4 casas decimais.", "BAD_USER_INPUT");
  const [whole, fraction = ""] = normalized.split(".");
  const units = Number(`${whole}${fraction.padEnd(4, "0")}`);
  if (!Number.isSafeInteger(units) || units <= 0 || units > MAX_AMOUNT_UNITS) throw graphQLError("A quantidade deve estar entre 0 e 1.000.000.000.", "BAD_USER_INPUT");
  return units;
}

function formatUnits(units: number) {
  return (units / SCALE).toFixed(4).replace(/0+$/, "").replace(/\.$/, "");
}

function formatPrice(micros: number) {
  return (micros / 1_000_000).toFixed(6).replace(/0+$/, "").replace(/\.$/, "");
}

function calculateNextPriceMicros(priceMicros: number, quoteUnits: number, direction: Direction) {
  const impactBps = Math.min(500, Math.max(1, Math.round((quoteUnits / SCALE) / 100)));
  const multiplier = direction === "SELL" ? 1 - impactBps / 10_000 : 1 + impactBps / 10_000;
  return Math.max(1, Math.round(priceMicros * multiplier));
}

async function updateAssetPrice(
  filter: Record<string, unknown>,
  priceMicros: number,
  session: any,
) {
  const result = await FinanceAssetModel.updateOne(
    filter,
    { $set: { priceMicros }, $inc: { revision: 1 } },
    { session },
  );
  if (result.matchedCount !== 1) {
    throw new Error("Não foi possível atualizar a cotação do ativo financeiro.");
  }
}

async function ensureAssets() {
  await FinanceAssetModel.bulkWrite(FINANCE_ASSETS.map((symbol) => ({
    updateOne: {
      filter: { symbol },
      update: { $setOnInsert: { symbol, ...ASSET_SEEDS[symbol], totalSupplyUnits: 0, revision: 0 } },
      upsert: true,
    },
  })));
  const otk = await FinanceAssetModel.findOne({ symbol: "OTK" }).lean();
  if (!otk) return;
  const tradedAssets = await FinanceLedgerModel.distinct("asset", { type: "SWAP" });
  await FinanceAssetModel.updateMany(
    { symbol: { $ne: "OTK", $nin: tradedAssets }, pairPriceMicros: { $ne: 1_000_000 } },
    { $set: { pairPriceMicros: 1_000_000, priceMicros: otk.priceMicros }, $inc: { revision: 1 } },
  );
}

function accountId(userID: string, asset: FinanceAssetSymbol) {
  return `user:${userID}:${asset}`;
}

async function getConfiguredTreasuryUser(session: any) {
  if (!FINANCE_TREASURY_USER_ID || !Types.ObjectId.isValid(FINANCE_TREASURY_USER_ID)) {
    throw graphQLError("A tesouraria financeira não está configurada no servidor.", "SERVICE_UNAVAILABLE");
  }
  const user = await UserModel.findById(FINANCE_TREASURY_USER_ID).select("_id accountType").lean();
  if (!user || user.accountType !== "HADES") {
    throw graphQLError("A tesouraria financeira configurada não é uma conta HADES válida.", "SERVICE_UNAVAILABLE");
  }
  return user;
}

function systemAccountId(asset: string) {
  return `system:treasury:${asset}`;
}

function canonical(value: unknown) {
  return JSON.stringify(value);
}

function ledgerHash(value: unknown) {
  if (!LEDGER_HMAC_SECRET || LEDGER_HMAC_SECRET.length < 32) {
    throw new Error("FINANCE_LEDGER_HMAC_SECRET precisa ter pelo menos 32 caracteres.");
  }
  return createHmac("sha256", LEDGER_HMAC_SECRET).update(canonical(value)).digest("hex");
}

async function allocateSequence(session: Parameters<typeof FinanceDB.startSession>[0] extends never ? never : any) {
  const sequence = await FinanceSequenceModel.findOneAndUpdate(
    { key: "ledger" },
    { $setOnInsert: { lastHash: GENESIS_HASH }, $inc: { value: 1 } },
    { upsert: true, new: true, session },
  ).lean();
  if (!sequence) throw new Error("Não foi possível reservar a sequência financeira.");
  return { sequence: sequence.value, previousHash: sequence.value === 1 ? GENESIS_HASH : sequence.lastHash };
}

function pointsAccountId(userID: string) {
  return `points:user:${userID}`;
}

async function allocatePointsSequence(session: any) {
  const sequence = await FinancePointsSequenceModel.findOneAndUpdate(
    { key: "points" },
    { $setOnInsert: { lastHash: GENESIS_HASH }, $inc: { value: 1 } },
    { upsert: true, new: true, session },
  ).lean();
  if (!sequence) throw new Error("Não foi possível reservar a sequência de pontos.");
  return { sequence: sequence.value, previousHash: sequence.value === 1 ? GENESIS_HASH : sequence.lastHash };
}

async function changePointsAccount(userID: string, delta: number, session: any) {
  const user = new Types.ObjectId(userID);
  const account = await FinancePointsAccountModel.findOne({ user }).session(session).lean();
  if (delta < 0 && (!account || account.balanceUnits < Math.abs(delta))) {
    throw graphQLError("Saldo insuficiente de Otaku Points.", "BAD_USER_INPUT");
  }
  const filter: Record<string, unknown> = { accountId: pointsAccountId(userID), user };
  if (account) filter._id = account._id;
  const result = await FinancePointsAccountModel.updateOne(
    filter,
    { $inc: { balanceUnits: delta, revision: 1 }, $setOnInsert: { accountId: pointsAccountId(userID), user } },
    { upsert: true, session },
  );
  if (!result.modifiedCount && delta < 0) throw graphQLError("Saldo insuficiente de Otaku Points.", "BAD_USER_INPUT");
}

async function changeAccount(account: string, asset: FinanceAssetSymbol, delta: number, user: Types.ObjectId | null, session: any) {
  const filter: Record<string, unknown> = { accountId: account, asset };
  if (delta < 0) {
    const existing = await FinanceAccountModel.findOne({ accountId: account, asset }).session(session).lean();
    if (!existing || existing.balanceUnits < Math.abs(delta)) throw graphQLError("Saldo insuficiente.", "BAD_USER_INPUT");
    filter._id = existing._id;
  }
  const result = await FinanceAccountModel.updateOne(
    filter,
    { $inc: { balanceUnits: delta, revision: 1 }, $setOnInsert: { user, accountId: account, asset } },
    { upsert: true, session },
  );
  if (!result.modifiedCount && delta < 0) throw graphQLError("Saldo insuficiente.", "BAD_USER_INPUT");
}

function serializeEntry(entry: any, viewerUserID?: string) {
  const userAssetPosting = entry.postings?.find((posting: { accountId: string; asset: FinanceAssetSymbol }) => posting.accountId === accountId(String(entry.user), entry.asset) && posting.asset === entry.asset);
  const treasuryReceiptPosting = entry.type === "SWAP" && viewerUserID && String(entry.user) !== viewerUserID
    ? entry.postings?.find((posting: { accountId: string; asset: FinanceAssetSymbol; units: number }) => posting.accountId === accountId(viewerUserID, posting.asset) && posting.units > 0)
    : null;
  const isGasReceipt = Boolean(treasuryReceiptPosting);
  const isReceivedTransfer = entry.type === "TRANSFER"
    && viewerUserID
    && String(entry.user) !== viewerUserID
    && entry.postings?.some((posting: { accountId: string; asset: FinanceAssetSymbol; units: number }) => posting.accountId === accountId(viewerUserID, entry.asset) && posting.units > 0);
  const direction: Direction | "RECEIVE" = entry.type === "TRANSFER"
    ? (isReceivedTransfer ? "RECEIVE" : "TRANSFER")
    : entry.type === "MINT" || (userAssetPosting?.units ?? 0) >= 0 ? "BUY" : "SELL";
  return {
    id: entry.entryId,
    type: entry.type,
    direction: isGasReceipt ? "RECEIVE" : direction,
    asset: isGasReceipt ? treasuryReceiptPosting.asset : entry.asset,
    amount: isGasReceipt ? formatUnits(treasuryReceiptPosting.units) : formatUnits(entry.amountUnits),
    quoteAsset: isGasReceipt ? treasuryReceiptPosting.asset : entry.quoteAsset,
    quoteAmount: isGasReceipt ? formatUnits(treasuryReceiptPosting.units) : formatUnits(entry.quoteUnits),
    price: formatPrice(entry.priceMicros),
    sequence: entry.sequence,
    hash: entry.hash,
    transactionKind: isGasReceipt ? "GAS_REVENUE" : entry.transactionKind ?? (entry.type === "MINT" ? "REAL_PAYMENT" : "INTERNAL_SWAP"),
    feeRate: (entry.feeRateBps ?? 0) / 100,
    feeAmount: entry.feeAmount ?? 0,
    feeCurrency: entry.feeCurrency ?? (entry.type === "MINT" ? "BRL" : "OTK"),
    providerFeeRate: (entry.providerFeeRateBps ?? 0) / 100,
    providerFeeAmount: entry.providerFeeAmount ?? 0,
    providerFeeCurrency: entry.providerFeeCurrency ?? (entry.type === "MINT" ? "BRL" : "OTK"),
    paymentProvider: entry.paymentProvider === "OTAKUPAY" ? "OTASWAP" : entry.paymentProvider ?? (entry.type === "MINT" ? "SIMULATED" : "OTASWAP"),
    providerTransactionId: entry.providerTransactionId ?? null,
    createdAt: new Date(entry.createdAt).toISOString(),
  };
}

class FinanceService {
  static async initializePointsAccount(userID: string, balance: number) {
    const user = parseObjectID(userID, "Usuário");
    if (!Number.isSafeInteger(balance) || balance < 0) throw new Error("Saldo inicial de pontos inválido.");
    await FinancePointsAccountModel.updateOne(
      { user },
      { $setOnInsert: { accountId: pointsAccountId(userID), user, balanceUnits: balance, revision: 0 } },
      { upsert: true },
    );
  }

  static getUsdBrlRate() {
    throw graphQLError(FINANCE_EXCHANGE_DISABLED_MESSAGE, "SERVICE_UNAVAILABLE");
  }
  static async getMarket() {
    throw graphQLError(FINANCE_EXCHANGE_DISABLED_MESSAGE, "SERVICE_UNAVAILABLE");
    /*
    const assets = await FinanceAssetModel.find().sort({ symbol: 1 }).lean();
    const holderGroups = await FinanceAccountModel.aggregate<{ _id: FinanceAssetSymbol; users: Types.ObjectId[] }>([
      { $match: { user: { $ne: null }, balanceUnits: { $gt: 0 } } },
      { $group: { _id: "$asset", users: { $addToSet: "$user" } } },
    ]);
    const holdersByAsset = Object.fromEntries(
      holderGroups.map((group) => [group._id, group.users.length]),
    ) as Partial<Record<FinanceAssetSymbol, number>>;
    const liquidityByAsset = Object.fromEntries(FINANCE_ASSETS.map((symbol) => [symbol, 0])) as Record<FinanceAssetSymbol, number>;
    const volume24hByAsset = Object.fromEntries(FINANCE_ASSETS.map((symbol) => [symbol, 0])) as Record<FinanceAssetSymbol, number>;
    const swaps = await FinanceLedgerModel.find({ type: "SWAP", asset: { $ne: "OTK" } }).select({ asset: 1, quoteUnits: 1, postings: 1 }).lean();
    for (const swap of swaps) {
      const userAssetPosting = swap.postings.find((posting) => posting.accountId.startsWith("user:") && posting.asset === swap.asset);
      if (!userAssetPosting) continue;
      liquidityByAsset[swap.asset] += userAssetPosting.units >= 0 ? swap.quoteUnits : -swap.quoteUnits;
    }
    liquidityByAsset.OTK = FINANCE_ASSETS.filter((symbol) => symbol !== "OTK").reduce((total, symbol) => total + Math.max(0, liquidityByAsset[symbol]), 0);
    const since24h = new Date(Date.now() - 24 * 60 * 60 * 1000);
    const recentEntries = await FinanceLedgerModel.find({ createdAt: { $gte: since24h } }).select({ type: 1, asset: 1, amountUnits: 1, quoteUnits: 1, priceMicros: 1 }).lean();
    const otkPriceUsd = (assets.find((asset) => asset.symbol === "OTK")?.priceMicros ?? ASSET_SEEDS.OTK.priceMicros) / 1_000_000;
    for (const entry of recentEntries) {
      const volumeValue = entry.type === "MINT"
        ? (entry.amountUnits / SCALE) * (entry.priceMicros / 1_000_000)
        : entry.asset === "OTK" ? (entry.quoteUnits / SCALE) * otkPriceUsd : entry.quoteUnits / SCALE;
      volume24hByAsset[entry.asset] += volumeValue;
      if (entry.type === "SWAP" && entry.asset !== "OTK") volume24hByAsset.OTK += (entry.quoteUnits / SCALE) * otkPriceUsd;
    }
    return assets.map((asset) => ({
      symbol: asset.symbol,
      name: asset.name,
      totalSupply: formatUnits(asset.totalSupplyUnits),
      maxSupply: formatUnits(asset.maxSupplyUnits),
      price: asset.symbol === "OTK" ? formatPrice(asset.priceMicros) : formatPrice((asset.pairPriceMicros * (assets.find((candidate) => candidate.symbol === "OTK")?.priceMicros ?? ASSET_SEEDS.OTK.priceMicros)) / 1_000_000),
      pairPrice: asset.symbol === "OTK" ? "0" : formatPrice(asset.pairPriceMicros),
      liquidity: formatUnits(Math.max(0, liquidityByAsset[asset.symbol])),
      volume24h: volume24hByAsset[asset.symbol].toFixed(4),
      holders: holdersByAsset[asset.symbol] ?? 0,
    }));
    */
  }

  static async getWallet(userID: string) {
    parseObjectID(userID, "Usuário");
    throw graphQLError(FINANCE_EXCHANGE_DISABLED_MESSAGE, "SERVICE_UNAVAILABLE");
  }

  static async getTransactions(userID: string, limit = 20) {
    parseObjectID(userID, "Usuário");
    void limit;
    throw graphQLError(FINANCE_EXCHANGE_DISABLED_MESSAGE, "SERVICE_UNAVAILABLE");
  }

  private static async requireHades(userID: string) {
    const user = await UserModel.findById(parseObjectID(userID, "Usuário")).select("accountType").lean();
    if (user?.accountType !== "HADES") throw graphQLError("Apenas HADES pode acessar a auditoria financeira.", "FORBIDDEN");
  }

  static async getAdminTransactions(userID: string, transactionID?: string | null, limit = 50) {
    await this.requireHades(userID);
    const safeLimit = Math.min(Math.max(Math.trunc(limit || 50), 1), 200);
    const filter = transactionID?.trim() ? { entryId: transactionID.trim() } : {};
    const entries = await FinanceLedgerModel.find(filter).sort({ sequence: -1 }).limit(safeLimit).lean();
    return entries.map((entry) => serializeEntry(entry));
  }

  static async getAdminSummary(userID: string, from?: string | null, to?: string | null) {
    await this.requireHades(userID);
    const createdAt: Record<string, Date> = {};
    if (from) createdAt.$gte = new Date(from);
    if (to) createdAt.$lte = new Date(to);
    const entries = await FinanceLedgerModel.find(Object.keys(createdAt).length ? { createdAt } : {}).select("type feeAmount feeCurrency providerFeeAmount providerFeeCurrency").lean();
    const totals = new Map<string, { totalFees: number; providerFees: number }>();
    for (const entry of entries) {
      const feeCurrency = entry.feeCurrency ?? (entry.type === "MINT" ? "BRL" : "OTK");
      const providerFeeCurrency = entry.providerFeeCurrency ?? feeCurrency;
      const fee = totals.get(feeCurrency) ?? { totalFees: 0, providerFees: 0 };
      fee.totalFees += entry.feeAmount ?? 0;
      totals.set(feeCurrency, fee);
      if ((entry.providerFeeAmount ?? 0) > 0) {
        const provider = totals.get(providerFeeCurrency) ?? { totalFees: 0, providerFees: 0 };
        provider.providerFees += entry.providerFeeAmount ?? 0;
        totals.set(providerFeeCurrency, provider);
      }
    }
    if (!FINANCE_TREASURY_USER_ID) throw graphQLError("A tesouraria financeira não está configurada no servidor.", "SERVICE_UNAVAILABLE");
    const treasuryAccounts = await FinanceAccountModel.find({ accountId: new RegExp(`^user:${FINANCE_TREASURY_USER_ID}:`) }).select("asset balanceUnits").lean();
    return {
      transactionCount: entries.length,
      feeTotals: [...totals.entries()].map(([currency, values]) => ({
        currency,
        totalFees: values.totalFees,
        providerFees: values.providerFees,
        platformFees: values.totalFees - values.providerFees,
      })),
      treasuryBalances: treasuryAccounts.map((account) => ({ currency: account.asset, amount: formatUnits(account.balanceUnits) })),
    };
  }

  static async getPriceHistory(assetInput: string, range: "H24" | "WEEK" | "MONTH" | "YEAR" | "ALL") {
    void assetInput;
    void range;
    throw graphQLError(FINANCE_EXCHANGE_DISABLED_MESSAGE, "SERVICE_UNAVAILABLE");
    /*
    const asset = assetInput.toUpperCase() as FinanceAssetSymbol;
    const since = range === "H24" ? new Date(Date.now() - 24 * 60 * 60 * 1000)
      : range === "WEEK" ? new Date(Date.now() - 7 * 24 * 60 * 60 * 1000)
        : range === "MONTH" ? new Date(Date.now() - 30 * 24 * 60 * 60 * 1000)
          : range === "YEAR" ? new Date(Date.now() - 365 * 24 * 60 * 60 * 1000)
            : null;
    const relevantSequences = asset === "OTK"
      ? await FinancePriceSnapshotModel.distinct("sequence", { asset: "OTK" })
      : await FinanceLedgerModel.distinct("sequence", { asset });
    const snapshotFilter = { asset, sequence: { $in: relevantSequences }, ...(since ? { createdAt: { $gte: since } } : {}) };
    const snapshots = await FinancePriceSnapshotModel.find(snapshotFilter).sort({ createdAt: 1 }).limit(5000).lean();
    const points = snapshots.map((snapshot) => ({ timestamp: snapshot.createdAt.toISOString(), price: formatPrice(snapshot.priceMicros) }));
    const openingSnapshot = since
      ? await FinancePriceSnapshotModel.findOne({ ...snapshotFilter, createdAt: { $lt: since } }).sort({ createdAt: -1 }).lean()
      : null;
    const openingPriceMicros = openingSnapshot?.priceMicros ?? (asset === "OTK" ? ASSET_SEEDS[asset].priceMicros : ASSET_SEEDS[asset].pairPriceMicros);
    const openingTimestamp = openingSnapshot?.createdAt ?? (snapshots[0]?.createdAt ? new Date(snapshots[0].createdAt.getTime() - 1) : new Date());
    if (snapshots.length > 0 && snapshots[0].priceMicros !== openingPriceMicros) {
      points.unshift({
        timestamp: openingSnapshot && since ? since.toISOString() : openingTimestamp.toISOString(),
        price: formatPrice(openingPriceMicros),
      });
    }
    return points; */
  }

  static async transferToUser(senderID: string, recipientID: string, assetInput: string, amountInput: string, idempotencyKey: string, referenceId: string): Promise<{ id: string; amount: number; asset: string }> {
    void senderID;
    void recipientID;
    void assetInput;
    void amountInput;
    void idempotencyKey;
    void referenceId;
    throw graphQLError(FINANCE_EXCHANGE_DISABLED_MESSAGE, "SERVICE_UNAVAILABLE");
    /*
    const senderIDValue = parseObjectID(senderID, "Remetente");
    const recipientIDValue = parseObjectID(recipientID, "Destinatário");
    if (senderIDValue === recipientIDValue) throw graphQLError("Você não pode enviar ativos para si mesmo.", "BAD_USER_INPUT");
    const asset = assetInput.toUpperCase() as FinanceAssetSymbol;
    if (!FINANCE_ASSETS.includes(asset)) throw graphQLError("Ativo financeiro inválido.", "BAD_USER_INPUT");
    if (!idempotencyKey || idempotencyKey.length > 120) throw graphQLError("Chave de idempotência inválida.", "BAD_USER_INPUT");
    const amountUnits = parseAmount(amountInput);
    await ensureAssets();
    const existing = await FinanceIdempotencyModel.findOne({ user: senderIDValue, key: idempotencyKey }).lean();
    if (existing) {
      const entry = await FinanceLedgerModel.findOne({ entryId: existing.entryId }).lean();
      if (entry) return serializeEntry(entry);
    }
    const session = await FinanceDB.startSession();
    try {
      let result: any;
      await session.withTransaction(async () => {
        const assetDoc = await FinanceAssetModel.findOne({ symbol: asset }).session(session).lean();
        if (!assetDoc) throw new Error("Ativo financeiro não inicializado.");
        const senderObjectId = new Types.ObjectId(senderIDValue);
        const recipientObjectId = new Types.ObjectId(recipientIDValue);
        await changeAccount(accountId(senderIDValue, asset), asset, -amountUnits, senderObjectId, session);
        await changeAccount(accountId(recipientIDValue, asset), asset, amountUnits, recipientObjectId, session);
        const entryID = randomUUID();
        const createdAt = new Date();
        const postings = [
          { accountId: accountId(senderIDValue, asset), asset, units: -amountUnits },
          { accountId: accountId(recipientIDValue, asset), asset, units: amountUnits },
        ];
        const allocation = await allocateSequence(session);
        const hash = ledgerHash({ sequence: allocation.sequence, entryID, user: senderIDValue, type: "TRANSFER", asset, amountUnits, recipient: recipientIDValue, referenceId, previousHash: allocation.previousHash, createdAt: createdAt.toISOString() });
        await FinanceLedgerModel.create([{ sequence: allocation.sequence, entryId: entryID, idempotencyKey, user: senderObjectId, type: "TRANSFER", asset, amountUnits, quoteAsset: asset, quoteUnits: amountUnits, priceMicros: assetDoc.priceMicros, postings, previousHash: allocation.previousHash, hash, createdAt, transactionKind: "INTERNAL_SWAP", feeRateBps: 0, feeAmount: 0, feeCurrency: asset, providerFeeRateBps: 0, providerFeeAmount: 0, providerFeeCurrency: asset, paymentProvider: "OTASWAP", providerTransactionId: null, referenceType: "COMMENT_SUPPORT", referenceId }], { session, ordered: true });
        await FinanceSequenceModel.updateOne({ key: "ledger", value: allocation.sequence }, { $set: { lastHash: hash } }, { session });
        await FinanceIdempotencyModel.create([{ key: idempotencyKey, user: senderObjectId, entryId: entryID, createdAt }], { session, ordered: true });
        const entry = await FinanceLedgerModel.findOne({ entryId: entryID }).session(session).lean();
        result = serializeEntry(entry);
      });
      return result;
    } finally {
      await session.endSession();
    }
  */
  }

  static async recordPointsTransfer(senderID: string, recipientID: string, amount: number, idempotencyKey: string, referenceId: string) {
    const senderIDValue = parseObjectID(senderID, "Remetente");
    const recipientIDValue = parseObjectID(recipientID, "Destinatário");
    if (senderIDValue === recipientIDValue) throw graphQLError("Você não pode enviar Otaku Points para si mesmo.", "BAD_USER_INPUT");
    if (!Number.isSafeInteger(amount) || amount <= 0) throw graphQLError("A quantidade de Otaku Points deve ser um inteiro maior que zero.", "BAD_USER_INPUT");
    if (!idempotencyKey || idempotencyKey.length > 120) throw graphQLError("Chave de idempotência inválida.", "BAD_USER_INPUT");
    const existing = await FinancePointsLedgerModel.findOne({ sender: senderIDValue, idempotencyKey }).lean();
    if (existing) return { id: existing.entryId, amount: existing.amountUnits };
    const session = await FinanceDB.startSession();
    try {
      const result = await (async (): Promise<{ id: string; amount: number }> => {
        const senderObjectId = new Types.ObjectId(senderIDValue);
        const recipientObjectId = new Types.ObjectId(recipientIDValue);
        const duplicate = await FinancePointsLedgerModel.findOne({ sender: senderObjectId, idempotencyKey }).session(session).lean();
        if (duplicate) {
          return { id: duplicate.entryId, amount: duplicate.amountUnits };
        }
        await changePointsAccount(senderIDValue, -amount, session);
        await changePointsAccount(recipientIDValue, amount, session);
        const entryID = randomUUID();
        const createdAt = new Date();
        const allocation = await allocatePointsSequence(session);
        const hash = ledgerHash({ sequence: allocation.sequence, entryID, kind: "TRANSFER", sender: senderIDValue, recipient: recipientIDValue, amount, referenceType: "COMMENT_SUPPORT", referenceId, previousHash: allocation.previousHash, createdAt: createdAt.toISOString() });
        await FinancePointsLedgerModel.create([{ sequence: allocation.sequence, entryId: entryID, idempotencyKey, kind: "TRANSFER", sender: senderObjectId, recipient: recipientObjectId, amountUnits: amount, referenceType: "COMMENT_SUPPORT", referenceId, previousHash: allocation.previousHash, hash, createdAt }], { session, ordered: true });
        await FinancePointsSequenceModel.updateOne({ key: "points", value: allocation.sequence }, { $set: { lastHash: hash } }, { session });
        return { id: entryID, amount };
      })();
      return result;
    } finally {
      await session.endSession();
    }
  }

  static async recordPointsAdjustment(userID: string, delta: number, idempotencyKey: string, referenceType: string, referenceId: string) {
    const userIDValue = parseObjectID(userID, "Usuário");
    if (!Number.isSafeInteger(delta) || delta === 0) throw graphQLError("A alteração de Otaku Points é inválida.", "BAD_USER_INPUT");
    if (!idempotencyKey || idempotencyKey.length > 120) throw graphQLError("Chave de idempotência inválida.", "BAD_USER_INPUT");
    const existing = await FinancePointsLedgerModel.findOne({ user: userIDValue, idempotencyKey }).lean();
    if (existing) return { id: existing.entryId, amount: existing.amountUnits };
    const session = await FinanceDB.startSession();
    try {
      // O espelho de Otaku Points precisa continuar funcionando mesmo quando o Mongo local
      // está sem transações multi-documento habilitadas.
      const result = await (async (): Promise<{ id: string; amount: number }> => {
        const userObjectId = new Types.ObjectId(userIDValue);
        const duplicate = await FinancePointsLedgerModel.findOne({ user: userObjectId, idempotencyKey }).session(session).lean();
        if (duplicate) {
          return { id: duplicate.entryId, amount: duplicate.amountUnits };
        }
        await changePointsAccount(userIDValue, delta, session);
        const entryID = randomUUID();
        const createdAt = new Date();
        const kind = delta > 0 ? "CREDIT" as const : "DEBIT" as const;
        const amount = Math.abs(delta);
        const allocation = await allocatePointsSequence(session);
        const hash = ledgerHash({ sequence: allocation.sequence, entryID, kind, user: userIDValue, amount, referenceType, referenceId, previousHash: allocation.previousHash, createdAt: createdAt.toISOString() });
        await FinancePointsLedgerModel.create([{ sequence: allocation.sequence, entryId: entryID, idempotencyKey, kind, user: userObjectId, amountUnits: amount, referenceType, referenceId, previousHash: allocation.previousHash, hash, createdAt }], { session, ordered: true });
        await FinancePointsSequenceModel.updateOne({ key: "points", value: allocation.sequence }, { $set: { lastHash: hash } }, { session });
        return { id: entryID, amount };
      })();
      return result;
    } finally {
      await session.endSession();
    }
  }

  static async exchange(userID: string, assetInput: string, direction: Direction, amountInput: string, idempotencyKey: string) {
    void userID;
    void assetInput;
    void direction;
    void amountInput;
    void idempotencyKey;
    throw graphQLError(FINANCE_EXCHANGE_DISABLED_MESSAGE, "SERVICE_UNAVAILABLE");
    /*
    const userIDValue = parseObjectID(userID, "Usuário");
    const asset = assetInput.toUpperCase() as FinanceAssetSymbol;
    if (!FINANCE_ASSETS.includes(asset)) throw graphQLError("Moeda financeira inválida.", "BAD_USER_INPUT");
    if (!idempotencyKey || idempotencyKey.length > 120) throw graphQLError("Chave de idempotência inválida.", "BAD_USER_INPUT");
    if (direction === "SELL" && asset === "OTK") throw graphQLError("OTK não pode ser vendido neste mercado.", "BAD_USER_INPUT");
    const amountUnits = parseAmount(amountInput);
    await ensureAssets();
    const existing = await FinanceIdempotencyModel.findOne({ user: userIDValue, key: idempotencyKey }).lean();
    if (existing) {
      const entry = await FinanceLedgerModel.findOne({ entryId: existing.entryId }).lean();
      if (entry) return serializeEntry(entry);
    }

    const transactionKind = asset === "OTK" ? "REAL_PAYMENT" as const : "INTERNAL_SWAP" as const;
    const feeRateBps = transactionKind === "REAL_PAYMENT" ? REAL_PAYMENT_FEE_BPS : INTERNAL_SWAP_FEE_BPS;
    const usdBrlRate = asset === "OTK" ? await getUsdBrlRate() : null;

    const session = await FinanceDB.startSession();
    try {
      let result: any;
      await session.withTransaction(async () => {
        const assetDoc = await FinanceAssetModel.findOne({ symbol: asset }).session(session).lean();
        const otkDoc = await FinanceAssetModel.findOne({ symbol: "OTK" }).session(session).lean();
        if (!assetDoc || !otkDoc) throw new Error("Ativos financeiros não inicializados.");
        const priceMicros = assetDoc.priceMicros;
        let pairPriceMicros = asset === "OTK" ? 0 : assetDoc.pairPriceMicros;
        let updatedPriceMicros = priceMicros;
        let updatedOtkPriceMicros = otkDoc.priceMicros;
        const requestedAmountUnits = amountUnits;
        let quoteUnits = asset === "OTK" ? amountUnits : Math.max(1, Math.round(amountUnits * pairPriceMicros / 1_000_000));
        let feeAmount = 0;
        let feeCurrency = asset === "OTK" ? "BRL" : "OTK";
        let providerFeeAmount = 0;
        let providerFeeCurrency = asset === "OTK" ? "BRL" : "OTK";
        let netAmountUnits = amountUnits;
        let feeUnits = 0;
        const entryID = randomUUID();
        const userObjectID = new Types.ObjectId(userIDValue);
        const hadesUser = await getConfiguredTreasuryUser(session);
        const treasuryAccount = (currency: FinanceAssetSymbol) => accountId(String(hadesUser._id), currency);
        const treasuryOwner = new Types.ObjectId(String(hadesUser._id));
        const postings: { accountId: string; asset: FinanceAssetSymbol; units: number }[] = [];

        if (asset === "OTK") {
          feeUnits = Math.round(requestedAmountUnits * feeRateBps / 10_000);
          netAmountUnits = requestedAmountUnits - feeUnits;
          const grossUsd = (requestedAmountUnits / SCALE) * (priceMicros / 1_000_000);
          feeAmount = grossUsd * (usdBrlRate ?? USD_BRL_FALLBACK_RATE) * feeRateBps / 10_000;
          providerFeeAmount = grossUsd * (usdBrlRate ?? USD_BRL_FALLBACK_RATE) * STRIPE_PIX_FEE_BPS / 10_000;
          if (netAmountUnits <= 0) throw graphQLError("A quantidade é pequena demais para aplicar a taxa.", "BAD_USER_INPUT");
          if (otkDoc.totalSupplyUnits + netAmountUnits > otkDoc.maxSupplyUnits) throw graphQLError("A cunhagem ultrapassaria o max supply.", "BAD_USER_INPUT");
          await changeAccount(accountId(userIDValue, "OTK"), "OTK", netAmountUnits, userObjectID, session);
          await FinanceAssetModel.updateOne({ symbol: "OTK", totalSupplyUnits: { $lte: otkDoc.maxSupplyUnits - netAmountUnits } }, { $inc: { totalSupplyUnits: netAmountUnits, revision: 1 } }, { session });
          updatedPriceMicros = calculateNextPriceMicros(priceMicros, quoteUnits, "BUY");
          updatedOtkPriceMicros = updatedPriceMicros;
          await updateAssetPrice({ symbol: "OTK", revision: otkDoc.revision + 1 }, updatedPriceMicros, session);
          postings.push({ accountId: accountId(userIDValue, "OTK"), asset: "OTK", units: netAmountUnits }, { accountId: systemAccountId("OTK"), asset: "OTK", units: -netAmountUnits });
        } else if (direction === "BUY") {
          // No swap, o valor informado pelo usuário já inclui o GAS. Portanto,
          // a taxa precisa ser calculada sobre o total debitado, não adicionada
          // por fora do valor da compra.
          feeUnits = Math.round(quoteUnits * feeRateBps / (10_000 - feeRateBps));
          feeAmount = feeUnits / SCALE;
          if (assetDoc.totalSupplyUnits + amountUnits > assetDoc.maxSupplyUnits) throw graphQLError("A cunhagem ultrapassaria o max supply.", "BAD_USER_INPUT");
          await changeAccount(accountId(userIDValue, "OTK"), "OTK", -(quoteUnits + feeUnits), userObjectID, session);
          await changeAccount(accountId(userIDValue, asset), asset, amountUnits, userObjectID, session);
          await changeAccount(treasuryAccount("OTK"), "OTK", feeUnits, treasuryOwner, session);
          await FinanceAssetModel.updateOne({ symbol: asset }, { $inc: { totalSupplyUnits: amountUnits, revision: 1 } }, { session });
          pairPriceMicros = calculateNextPriceMicros(pairPriceMicros, quoteUnits, direction);
          const nextOtkPriceMicros = calculateNextPriceMicros(otkDoc.priceMicros, quoteUnits, "SELL");
          updatedOtkPriceMicros = nextOtkPriceMicros;
          await updateAssetPrice({ symbol: "OTK", revision: otkDoc.revision }, nextOtkPriceMicros, session);
          updatedPriceMicros = Math.max(1, Math.round(pairPriceMicros * nextOtkPriceMicros / 1_000_000));
          const assetUpdate = await FinanceAssetModel.updateOne({ symbol: asset, revision: assetDoc.revision + 1 }, { $set: { priceMicros: updatedPriceMicros, pairPriceMicros }, $inc: { revision: 1 } }, { session });
          if (assetUpdate.matchedCount !== 1) throw new Error("Não foi possível atualizar a pool do ativo financeiro.");
          postings.push({ accountId: accountId(userIDValue, "OTK"), asset: "OTK", units: -(quoteUnits + feeUnits) }, { accountId: accountId(userIDValue, asset), asset, units: amountUnits }, { accountId: systemAccountId("OTK"), asset: "OTK", units: quoteUnits }, { accountId: treasuryAccount("OTK"), asset: "OTK", units: feeUnits }, { accountId: systemAccountId(asset), asset, units: -amountUnits });
        } else {
          // Na venda, a moeda paga é o próprio ativo vendido. O GAS não deve
          // ser retirado do OTK recebido.
          feeUnits = Math.round(requestedAmountUnits * feeRateBps / 10_000);
          feeAmount = feeUnits / SCALE;
          netAmountUnits = requestedAmountUnits - feeUnits;
          if (netAmountUnits <= 0) throw graphQLError("A quantidade é pequena demais para aplicar a taxa.", "BAD_USER_INPUT");
          quoteUnits = Math.max(1, Math.round(netAmountUnits * pairPriceMicros / 1_000_000));
          feeCurrency = asset;
          providerFeeCurrency = asset;
          await changeAccount(accountId(userIDValue, asset), asset, -requestedAmountUnits, userObjectID, session);
          await changeAccount(accountId(userIDValue, "OTK"), "OTK", quoteUnits, userObjectID, session);
          await changeAccount(treasuryAccount(asset), asset, feeUnits, treasuryOwner, session);
          await FinanceAssetModel.updateOne({ symbol: "OTK" }, { $inc: { totalSupplyUnits: quoteUnits, revision: 1 } }, { session });
          pairPriceMicros = calculateNextPriceMicros(pairPriceMicros, quoteUnits, direction);
          postings.push({ accountId: accountId(userIDValue, asset), asset, units: -requestedAmountUnits }, { accountId: accountId(userIDValue, "OTK"), asset: "OTK", units: quoteUnits }, { accountId: systemAccountId(asset), asset, units: netAmountUnits }, { accountId: treasuryAccount(asset), asset, units: feeUnits }, { accountId: systemAccountId("OTK"), asset: "OTK", units: -quoteUnits });
          const nextOtkPriceMicros = calculateNextPriceMicros(otkDoc.priceMicros, quoteUnits, "BUY");
          updatedOtkPriceMicros = nextOtkPriceMicros;
          await updateAssetPrice({ symbol: "OTK", revision: otkDoc.revision + 1 }, nextOtkPriceMicros, session);
          updatedPriceMicros = Math.max(1, Math.round(pairPriceMicros * nextOtkPriceMicros / 1_000_000));
          const assetUpdate = await FinanceAssetModel.updateOne({ symbol: asset, revision: assetDoc.revision }, { $set: { priceMicros: updatedPriceMicros, pairPriceMicros }, $inc: { revision: 1 } }, { session });
          if (assetUpdate.matchedCount !== 1) throw new Error("Não foi possível atualizar a pool do ativo financeiro.");
        }

        const allocation = await allocateSequence(session);
        const createdAt = new Date();
        const snapshots = [{ asset, priceMicros: asset === "OTK" ? updatedPriceMicros : pairPriceMicros, sequence: allocation.sequence, createdAt }];
        if (asset !== "OTK") snapshots.push({ asset: "OTK", priceMicros: updatedOtkPriceMicros, sequence: allocation.sequence, createdAt });
        await FinancePriceSnapshotModel.create(snapshots, { session, ordered: true });
        const hash = ledgerHash({ sequence: allocation.sequence, entryID, user: userIDValue, type: asset === "OTK" ? "MINT" : "SWAP", asset, amountUnits: netAmountUnits, requestedAmountUnits, quoteUnits, priceMicros, transactionKind, feeRateBps, feeAmount, feeCurrency, providerFeeAmount, postings, previousHash: allocation.previousHash, createdAt: createdAt.toISOString() });
        await FinanceLedgerModel.create([{ sequence: allocation.sequence, entryId: entryID, idempotencyKey, user: userObjectID, type: asset === "OTK" ? "MINT" : "SWAP", asset, amountUnits: netAmountUnits, quoteAsset: "OTK", quoteUnits, priceMicros, postings, previousHash: allocation.previousHash, hash, createdAt, transactionKind, feeRateBps, feeAmount, feeCurrency, providerFeeRateBps: asset === "OTK" ? STRIPE_PIX_FEE_BPS : 0, providerFeeAmount, providerFeeCurrency, paymentProvider: asset === "OTK" ? "SIMULATED" : "OTASWAP", providerTransactionId: null }], { session, ordered: true });
        await FinanceSequenceModel.updateOne({ key: "ledger", value: allocation.sequence }, { $set: { lastHash: hash } }, { session });
        await FinanceIdempotencyModel.create([{ key: idempotencyKey, user: userObjectID, entryId: entryID, createdAt }], { session, ordered: true });
        const entry = await FinanceLedgerModel.findOne({ entryId: entryID }).session(session).lean();
        result = serializeEntry(entry);
      });
      return result;
    } finally {
      await session.endSession();
    }
  */
  }
}

export { FinanceService, SCALE };
