import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";
import { Types } from "mongoose";

import { graphQLError } from "../../errors";
import { parseObjectID } from "../../validation";
import { UserModel } from "../user/model";
import { ChapterModel } from "../chapter/model";
import { MangaModel } from "../manga/model";
import { UserWalletModel } from "./model";
import { KrakenDB } from "../../../plugins/mongoose";
import { SHOP_ITEMS } from "./shop-catalog";
import { FinanceService } from "../finance/service";

function encryptionKey() {
  const configured = process.env.POINTS_ENCRYPTION_KEY;
  if (!configured) throw new Error("Configure POINTS_ENCRYPTION_KEY com uma chave aleatória de 32 bytes codificada em base64.");
  const key = Buffer.from(configured, "base64");
  if (key.length !== 32) throw new Error("POINTS_ENCRYPTION_KEY precisa ser uma chave base64 de 32 bytes.");
  return key;
}

function encryptBalance(value: number) {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", encryptionKey(), iv);
  const ciphertext = Buffer.concat([cipher.update(String(value), "utf8"), cipher.final()]);
  return `v1.${iv.toString("base64url")}.${cipher.getAuthTag().toString("base64url")}.${ciphertext.toString("base64url")}`;
}

function decryptBalance(value: string) {
  const [version, iv, tag, ciphertext] = value.split(".");
  if (version !== "v1" || !iv || !tag || !ciphertext) throw new Error("Formato do saldo criptografado inválido.");
  const decipher = createDecipheriv("aes-256-gcm", encryptionKey(), Buffer.from(iv, "base64url"));
  decipher.setAuthTag(Buffer.from(tag, "base64url"));
  const amount = Number(Buffer.concat([decipher.update(Buffer.from(ciphertext, "base64url")), decipher.final()]).toString("utf8"));
  if (!Number.isSafeInteger(amount) || amount < 0) throw new Error("Saldo criptografado inválido.");
  return amount;
}

async function createWallet(userID: string) {
  try {
    return await UserWalletModel.create({ user: userID, encryptedBalance: encryptBalance(0) });
  } catch (error: any) {
    if (error?.code !== 11000) throw error;
    return UserWalletModel.findOne({ user: userID });
  }
}

class WalletService {
  static async transferPoints(senderID: string, recipientID: string, amount: number, commentID: string, idempotencyKey: string) {
    const sender = parseObjectID(senderID, "Remetente");
    const recipient = parseObjectID(recipientID, "Destinatário");
    if (sender.toString() === recipient.toString()) throw graphQLError("Você não pode enviar pontos para si mesmo.", "BAD_USER_INPUT");
    if (!Number.isSafeInteger(amount) || amount <= 0) throw graphQLError("A quantidade de Otaku Points deve ser um inteiro maior que zero.", "BAD_USER_INPUT");
    if (!idempotencyKey || idempotencyKey.length > 120) throw graphQLError("Chave de idempotência inválida.", "BAD_USER_INPUT");
    const [existingSender, existingRecipient] = await Promise.all([
      UserWalletModel.findOne({ user: sender }),
      UserWalletModel.findOne({ user: recipient }),
    ]);
    const senderWallet = existingSender ?? await createWallet(sender);
    const recipientWallet = existingRecipient ?? await createWallet(recipient);
    if (!senderWallet || !recipientWallet) throw new Error("Não foi possível inicializar as carteiras.");
    if (senderWallet.transactions.some((transaction) => transaction.key === idempotencyKey)) return { id: idempotencyKey, amount };
    const currentSenderBalance = decryptBalance(senderWallet.encryptedBalance);
    if (currentSenderBalance < amount) throw graphQLError("Saldo insuficiente de Otaku Points.", "BAD_USER_INPUT");
    const currentRecipientBalance = decryptBalance(recipientWallet.encryptedBalance);
    const now = new Date();
    const transactionDescription = "Envio de Otaku Points";
    const receivedTransactionDescription = "Recebimento de Otaku Points";
    const senderChanged = await UserWalletModel.updateOne(
      { _id: senderWallet._id, revision: senderWallet.revision },
      { $set: { encryptedBalance: encryptBalance(currentSenderBalance - amount), updatedAt: now }, $inc: { revision: 1 }, $push: { transactions: { $each: [{ key: idempotencyKey, type: "COMMENT_TIP", amount: -amount, description: transactionDescription, itemId: commentID, createdAt: now }], $position: 0, $slice: 50 } } },
    );
    if (senderChanged.modifiedCount !== 1) throw graphQLError("A carteira mudou durante o envio. Tente novamente.", "CONFLICT");
    const recipientChanged = await UserWalletModel.updateOne(
      { _id: recipientWallet._id, revision: recipientWallet.revision },
      { $set: { encryptedBalance: encryptBalance(currentRecipientBalance + amount), updatedAt: now }, $inc: { revision: 1 }, $push: { transactions: { $each: [{ key: `${idempotencyKey}:received`, type: "COMMENT_TIP", amount, description: receivedTransactionDescription, itemId: commentID, createdAt: now }], $position: 0, $slice: 50 } } },
    );
    if (recipientChanged.modifiedCount !== 1) throw graphQLError("A carteira do destinatário mudou durante o envio. Tente novamente.", "CONFLICT");
    return { id: idempotencyKey, amount };
  }

  static async getWallet(userID: string) {
    const id = parseObjectID(userID, "Usuário");
    const wallet = await UserWalletModel.findOne({ user: id }).lean() ?? await createWallet(id);
    if (!wallet) throw new Error("Não foi possível carregar a carteira.");
    const legacyMelting = wallet.equipped?.fontStyle === "melting" || (!wallet.equipped?.fontStyle && wallet.equipped?.font === "melting");
    const balance = decryptBalance(wallet.encryptedBalance);
    // A carteira existente também precisa ter sua conta correspondente no banco financeiro.
    // O upsert usa $setOnInsert, então não sobrescreve um saldo financeiro já registrado.
    await FinanceService.initializePointsAccount(userID, balance);
    const transactions = [...(wallet.transactions ?? [])]
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
      .slice(0, 50);
    const chapterIDs = [...new Set(transactions
      .filter((transaction) => transaction.type === "CHAPTER_REWARD")
      .map((transaction) => transaction.key.split(":")[0])
      .filter((id) => Types.ObjectId.isValid(id)))];
    const chapters = chapterIDs.length
      ? await ChapterModel.find({ _id: { $in: chapterIDs } }).select("manga chapterNumber chapterTitle").lean()
      : [];
    const mangaIDs = [...new Set(chapters.map((chapter) => String(chapter.manga)))];
    const mangas = mangaIDs.length
      ? await MangaModel.find({ _id: { $in: mangaIDs } }).select("title").lean()
      : [];
    const mangaTitles = new Map(mangas.map((manga) => [String(manga._id), manga.title]));
    const chaptersByID = new Map(chapters.map((chapter) => [String(chapter._id), chapter]));
    return {
      balance,
      ownedItemIds: wallet.ownedItemIds ?? [],
      equipped: {
        fontStyle: legacyMelting ? undefined : wallet.equipped?.fontStyle ?? wallet.equipped?.font,
        fontColor: wallet.equipped?.fontColor,
        animation: wallet.equipped?.animation ?? (legacyMelting ? "melting" : undefined),
        frame: wallet.equipped?.frame,
      },
      transactions: transactions.map((transaction) => {
        const chapter = transaction.type === "CHAPTER_REWARD"
          ? chaptersByID.get(transaction.key.split(":")[0])
          : undefined;
        const mangaTitle = chapter ? mangaTitles.get(String(chapter.manga)) : undefined;
        const description = chapter
          ? `${mangaTitle ? `${mangaTitle} — ` : ""}Capítulo ${chapter.chapterNumber}`
          : transaction.type === "CHAPTER_REWARD"
            ? transaction.description.replace(/( — Capítulo \d+).*/, "$1")
            : transaction.description;
        return { ...transaction, description, id: transaction.key, createdAt: new Date(transaction.createdAt).toISOString() };
      }),
    };
  }

  static async getPublicStyle(userID: string) {
    const id = parseObjectID(userID, "Usuário");
    const wallet = await UserWalletModel.findOne({ user: id }).select("equipped").lean();
    const legacyMelting = wallet?.equipped?.fontStyle === "melting" || (!wallet?.equipped?.fontStyle && wallet?.equipped?.font === "melting");
    return { equipped: {
      fontStyle: legacyMelting ? undefined : wallet?.equipped?.fontStyle ?? wallet?.equipped?.font,
      fontColor: wallet?.equipped?.fontColor,
      animation: wallet?.equipped?.animation ?? (legacyMelting ? "melting" : undefined),
      frame: wallet?.equipped?.frame,
    } };
  }

  private static async changeBalance(userID: string, delta: number, transaction: { key: string; type: "CHAPTER_REWARD" | "SHOP_PURCHASE"; description: string; itemId?: string }, options: { rewardKey?: string; purchaseItemId?: string } = {}) {
    const id = parseObjectID(userID, "Usuário");
    await createWallet(id);
    for (let attempt = 0; attempt < 8; attempt += 1) {
      const wallet = await UserWalletModel.findOne({ user: id }).lean();
      if (!wallet) throw new Error("Não foi possível carregar a carteira.");
      if (options.rewardKey && wallet.rewardKeys.includes(options.rewardKey)) return { granted: false, ...await WalletService.getWallet(userID) };
      if (options.purchaseItemId && wallet.ownedItemIds.includes(options.purchaseItemId)) throw graphQLError("Você já possui este item.", "CONFLICT");
      const current = decryptBalance(wallet.encryptedBalance);
      if (current + delta < 0) throw graphQLError("Saldo insuficiente para esta compra.", "BAD_USER_INPUT");
      const now = new Date();
      const filter: Record<string, unknown> = { user: id, revision: wallet.revision };
      if (options.rewardKey) filter.rewardKeys = { $ne: options.rewardKey };
      if (options.purchaseItemId) filter.ownedItemIds = { $ne: options.purchaseItemId };
      const update: Record<string, unknown> = {
        $set: { encryptedBalance: encryptBalance(current + delta), updatedAt: now },
        $inc: { revision: 1 },
        $push: { transactions: { $each: [{ ...transaction, amount: delta, createdAt: now }], $position: 0, $slice: 50 } },
      };
      if (options.rewardKey) (update.$push as any).rewardKeys = options.rewardKey;
      if (options.purchaseItemId) (update as any).$addToSet = { ownedItemIds: options.purchaseItemId };
      const changed = await UserWalletModel.updateOne(filter as any, update as any);
      if (changed.modifiedCount) return { granted: true, ...await WalletService.getWallet(userID) };
    }
    throw graphQLError("Não foi possível atualizar a carteira agora. Tente novamente.", "CONFLICT");
  }

  static async rewardChapter(userID: string, chapterID: string, dayKey: string, description = "Leitura concluída") {
    const rewardKey = `${chapterID}:${dayKey}`;
    const wallet = await WalletService.getWallet(userID);
    await FinanceService.initializePointsAccount(userID, wallet.balance);
    const result = await WalletService.changeBalance(userID, 1, {
      key: rewardKey,
      type: "CHAPTER_REWARD",
      description,
    }, { rewardKey });
    await FinanceService.recordPointsAdjustment(userID, 1, `chapter-reward:${rewardKey}`, "CHAPTER_REWARD", rewardKey);
    return result;
  }

  static async purchaseItem(userID: string, itemID: string) {
    const item = SHOP_ITEMS.find((candidate) => candidate.id === itemID);
    if (!item) throw graphQLError("Item da loja não encontrado.", "NOT_FOUND");
    const wallet = await WalletService.getWallet(userID);
    await FinanceService.initializePointsAccount(userID, wallet.balance);
    const purchaseKey = `purchase:${new Types.ObjectId().toString()}`;
    const result = await WalletService.changeBalance(userID, -item.price, {
      key: purchaseKey,
      type: "SHOP_PURCHASE",
      description: item.name,
      itemId: item.id,
    }, { purchaseItemId: item.id });
    await FinanceService.recordPointsAdjustment(userID, -item.price, `shop-purchase:${purchaseKey}`, "SHOP_PURCHASE", item.id);
    return { ...result, purchasedItemId: item.id };
  }

  static async setEquipped(userID: string, itemID: string | null, type: "fontStyle" | "fontColor" | "animation" | "frame") {
    const id = parseObjectID(userID, "Usuário");
    if (itemID) {
      const item = SHOP_ITEMS.find((candidate) => candidate.id === itemID && candidate.type === type);
      if (!item) throw graphQLError("Item inválido para esta categoria.", "BAD_USER_INPUT");
    }
    for (let attempt = 0; attempt < 8; attempt += 1) {
      const wallet = await UserWalletModel.findOne({ user: id }).lean() ?? await createWallet(id);
      if (!wallet) throw new Error("Não foi possível carregar a carteira.");
      if (itemID && !wallet.ownedItemIds.includes(itemID)) throw graphQLError("Você não possui este item.", "FORBIDDEN");
      const equipped = { ...(wallet.equipped ?? {}) } as Record<string, string | undefined>;
      if (!equipped.fontStyle && equipped.font) equipped.fontStyle = equipped.font;
      if (equipped.fontStyle === "melting" || (!equipped.fontStyle && equipped.font === "melting")) {
        if (!(type === "fontStyle" && !itemID) && !equipped.animation) equipped.animation = "melting";
        if (equipped.fontStyle === "melting") delete equipped.fontStyle;
      }
      delete equipped.font;
      if (itemID) equipped[type] = itemID;
      else delete equipped[type];
      const result = await UserWalletModel.updateOne({ user: id, revision: wallet.revision, ...(itemID ? { ownedItemIds: itemID } : {}) }, { $set: { equipped, updatedAt: new Date() }, $inc: { revision: 1 } });
      if (result.modifiedCount) return WalletService.getWallet(userID);
    }
    throw graphQLError("Não foi possível atualizar o inventário agora. Tente novamente.", "CONFLICT");
  }

  static async publicStyleForUser(userID: string) {
    if (!await UserModel.exists({ _id: parseObjectID(userID, "Usuário") })) return { equipped: {} };
    return WalletService.getPublicStyle(userID);
  }
}

export { WalletService };
