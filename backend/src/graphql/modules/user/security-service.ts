import crypto from "node:crypto";

import { createUserToken } from "../../../services/auth/create-user-token";
import { hashPassword, verifyPassword } from "../../../services/auth/password-hashing";
import { graphQLError } from "../../errors";
import { UserModel } from "./model";
import { TwoFactorChallengeModel } from "./two-factor-model";
import { sendPasswordResetEmail, sendTwoFactorCode } from "./email-service";
import { serializeUser } from "./service";
import { normalizeDisableTwoFactor, normalizePasswordConfirmation } from "./validation";

const key = crypto.createHash("sha256").update(process.env.TWO_FACTOR_ENCRYPTION_KEY ?? process.env.JWT_SECRET ?? "development-only-key").digest();
const hash = (value: string) => crypto.createHash("sha256").update(value).digest("hex");
const token = (size = 32) => crypto.randomBytes(size).toString("hex");
const code = () => String(crypto.randomInt(0, 1_000_000)).padStart(6, "0");
const expires = (minutes: number) => new Date(Date.now() + minutes * 60_000);
const clean = (value: string) => value.replace(/\s+/g, "").trim();

function encodeBase32(value: Buffer) {
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567"; let bits = 0; let buffer = 0; let output = "";
  for (const byte of value) { buffer = (buffer << 8) | byte; bits += 8; while (bits >= 5) { output += alphabet[(buffer >>> (bits - 5)) & 31]; bits -= 5; } }
  if (bits) output += alphabet[(buffer << (5 - bits)) & 31];
  return output;
}
function decodeBase32(value: string) {
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567"; let bits = 0; let buffer = 0; const output: number[] = [];
  for (const char of value.replace(/=+$/, "").toUpperCase()) { const index = alphabet.indexOf(char); if (index < 0) throw new Error("Segredo inválido."); buffer = (buffer << 5) | index; bits += 5; if (bits >= 8) { output.push((buffer >>> (bits - 8)) & 255); bits -= 8; } }
  return Buffer.from(output);
}
function encrypt(value: string) { const iv = crypto.randomBytes(12); const cipher = crypto.createCipheriv("aes-256-gcm", key, iv); const body = Buffer.concat([cipher.update(value, "utf8"), cipher.final()]); return `${iv.toString("base64url")}.${cipher.getAuthTag().toString("base64url")}.${body.toString("base64url")}`; }
function decrypt(value: string) { const [iv, tag, body] = value.split("."); const decipher = crypto.createDecipheriv("aes-256-gcm", key, Buffer.from(iv, "base64url")); decipher.setAuthTag(Buffer.from(tag, "base64url")); return Buffer.concat([decipher.update(Buffer.from(body, "base64url")), decipher.final()]).toString("utf8"); }
function totp(secret: string, at = Date.now()) { const counter = Buffer.alloc(8); counter.writeBigUInt64BE(BigInt(Math.floor(at / 30_000))); const digest = crypto.createHmac("sha1", decodeBase32(secret)).update(counter).digest(); const offset = digest[digest.length - 1] & 15; return String((digest.readUInt32BE(offset) & 0x7fffffff) % 1_000_000).padStart(6, "0"); }
function validTotp(secret: string, value: string) { return [-1, 0, 1].some((offset) => totp(secret, Date.now() + offset * 30_000) === clean(value)); }
function makeRecoveryCodes() { return Array.from({ length: 8 }, () => `${code()}-${code()}`); }

async function completeTwoFactorSignIn(challengeID: string, input?: string | null, recoveryCode?: string | null) {
  const challenge = await TwoFactorChallengeModel.findOne({ tokenHash: hash(challengeID), purpose: "SIGN_IN_2FA", consumedAt: null }).lean();
  if (!challenge || challenge.expiresAt < new Date() || challenge.attempts >= 5) throw graphQLError("Código inválido ou expirado.", "UNAUTHENTICATED");
  const user = await UserModel.findById(challenge.userID).select("+twoFactor.secretEncrypted +twoFactor.recoveryCodeHashes").lean();
  if (!user?.twoFactor?.enabled) throw graphQLError("2FA não está ativo.", "UNAUTHENTICATED");
  let valid = false;
  if (recoveryCode) {
    for (const stored of (user.twoFactor.recoveryCodeHashes ?? [])) if ((await verifyPassword(clean(recoveryCode), stored)).valid) { valid = true; await UserModel.updateOne({ _id: user._id }, { $pull: { "twoFactor.recoveryCodeHashes": stored } }); break; }
  }
  if (!valid && input) valid = user.twoFactor.method === "EMAIL" ? challenge.codeHash === hash(clean(input)) : Boolean(user.twoFactor.secretEncrypted && validTotp(decrypt(user.twoFactor.secretEncrypted), input));
  if (!valid) { await TwoFactorChallengeModel.updateOne({ _id: challenge._id }, { $inc: { attempts: 1 } }); throw graphQLError("Código inválido ou expirado.", "UNAUTHENTICATED"); }
  await TwoFactorChallengeModel.updateOne({ _id: challenge._id }, { $set: { consumedAt: new Date() } });
  return { user: serializeUser(user), token: createUserToken(user), requiresTwoFactor: false, challengeID: null, twoFactorMethod: null };
}

async function signInSecondFactor(user: any) {
  const challengeID = token(24);
  const data: any = { userID: user._id, purpose: "SIGN_IN_2FA", tokenHash: hash(challengeID), expiresAt: expires(10) };
  if (user.twoFactor.method === "EMAIL") { const oneTimeCode = code(); data.codeHash = hash(oneTimeCode); await sendTwoFactorCode(user.email, oneTimeCode); }
  await TwoFactorChallengeModel.create(data);
  return { user: serializeUser(user), token: null, requiresTwoFactor: true, challengeID, twoFactorMethod: user.twoFactor.method };
}

async function requestPasswordReset(login: string) {
  const normalized = login.trim().toLowerCase();
  const user = await UserModel.findOne({ $or: [{ username: normalized }, { email: normalized }] }).lean();
  if (!user) return true;
  const recentRequests = await TwoFactorChallengeModel.countDocuments({ userID: user._id, purpose: "PASSWORD_RESET", createdAt: { $gt: new Date(Date.now() - 10 * 60_000) } });
  if (recentRequests >= 3) return true;
  const resetToken = token();
  await TwoFactorChallengeModel.deleteMany({ userID: user._id, purpose: "PASSWORD_RESET" });
  await TwoFactorChallengeModel.create({ userID: user._id, purpose: "PASSWORD_RESET", tokenHash: hash(resetToken), expiresAt: expires(15) });
  await sendPasswordResetEmail(user.email, resetToken);
  return true;
}

async function resetPassword(resetToken: string, newPassword: string, confirmPassword: string, twoFactorCode?: string | null) {
  const passwordData = normalizePasswordConfirmation({ newPassword, confirmPassword });
  const challenge = await TwoFactorChallengeModel.findOne({ tokenHash: hash(resetToken), purpose: "PASSWORD_RESET", consumedAt: null }).lean();
  if (!challenge || challenge.expiresAt < new Date()) throw graphQLError("O link é inválido ou expirou.", "UNAUTHENTICATED");
  const user = await UserModel.findById(challenge.userID).select("+twoFactor.secretEncrypted").lean();
  if (user?.twoFactor?.enabled && user.twoFactor.method === "APP" && (!twoFactorCode || !user.twoFactor.secretEncrypted || !validTotp(decrypt(user.twoFactor.secretEncrypted), twoFactorCode))) throw graphQLError("Informe um código válido do aplicativo autenticador.", "UNAUTHENTICATED");
  await UserModel.findByIdAndUpdate(challenge.userID, { $set: { passwordHash: await hashPassword(passwordData.newPassword) }, $unset: { password: "" }, $inc: { sessionVersion: 1 } });
  await TwoFactorChallengeModel.updateOne({ _id: challenge._id }, { $set: { consumedAt: new Date() } });
  return true;
}

async function changePassword(userID: string, currentPassword: string, newPassword: string, confirmPassword: string, twoFactorCode?: string | null) {
  const passwordData = normalizePasswordConfirmation({ newPassword, confirmPassword });
  const user = await UserModel.findById(userID).select("+passwordHash +password").lean();
  const currentHash = user?.passwordHash ?? user?.password ?? "";
  if (!user || !(await verifyPassword(currentPassword, currentHash)).valid) throw graphQLError("Senha atual inválida.", "UNAUTHENTICATED");
  if (user.twoFactor?.enabled && user.twoFactor.method === "APP" && (!twoFactorCode || !user.twoFactor.secretEncrypted || !validTotp(decrypt(user.twoFactor.secretEncrypted), twoFactorCode))) throw graphQLError("Informe um código válido do aplicativo autenticador.", "UNAUTHENTICATED");
  await UserModel.findByIdAndUpdate(userID, { $set: { passwordHash: await hashPassword(passwordData.newPassword) }, $unset: { password: "" }, $inc: { sessionVersion: 1 } });
  return true;
}

async function beginTwoFactorSetup(userID: string, method: "APP" | "EMAIL") {
  const user = await UserModel.findById(userID).lean(); if (!user) throw graphQLError("Usuário não encontrado.", "NOT_FOUND");
  const recoveryCodes = makeRecoveryCodes(); const updates: any = { "twoFactor.enabled": false, "twoFactor.method": method, "twoFactor.recoveryCodeHashes": await Promise.all(recoveryCodes.map((item) => hashPassword(item))) };
  let secret: string | null = null; let otpauthURI: string | null = null;
  if (method === "APP") { secret = encodeBase32(crypto.randomBytes(20)); updates["twoFactor.secretEncrypted"] = encrypt(secret); otpauthURI = `otpauth://totp/Kraken%20Mangas:${encodeURIComponent(`@${user.username}`)}?secret=${secret}&issuer=Kraken%20Mangas&algorithm=SHA1&digits=6&period=30`; }
  await UserModel.updateOne({ _id: userID }, { $set: updates });
  if (method === "EMAIL") { const challengeID = token(24); const oneTimeCode = code(); await TwoFactorChallengeModel.create({ userID, purpose: "EMAIL_2FA_SETUP", tokenHash: hash(challengeID), codeHash: hash(oneTimeCode), expiresAt: expires(10) }); await sendTwoFactorCode(user.email, oneTimeCode); }
  return { method, secret, otpauthURI, recoveryCodes };
}

async function confirmTwoFactorSetup(userID: string, input: string) {
  const user = await UserModel.findById(userID).select("+twoFactor.secretEncrypted").lean(); if (!user?.twoFactor?.method) throw graphQLError("Inicie a configuração do 2FA primeiro.", "BAD_USER_INPUT");
  let valid = false;
  if (user.twoFactor.method === "APP" && user.twoFactor.secretEncrypted) valid = validTotp(decrypt(user.twoFactor.secretEncrypted), input);
  if (user.twoFactor.method === "EMAIL") { const challenge = await TwoFactorChallengeModel.findOne({ userID, purpose: "EMAIL_2FA_SETUP", consumedAt: null }).sort({ createdAt: -1 }).lean(); valid = Boolean(challenge && challenge.expiresAt >= new Date() && challenge.codeHash === hash(clean(input))); if (challenge && valid) await TwoFactorChallengeModel.updateOne({ _id: challenge._id }, { $set: { consumedAt: new Date() } }); }
  if (!valid) throw graphQLError("Código inválido ou expirado.", "UNAUTHENTICATED");
  const updated = await UserModel.findByIdAndUpdate(userID, { $set: { "twoFactor.enabled": true } }, { returnDocument: "after" }).lean(); return serializeUser(updated);
}

async function disableTwoFactor(userID: string, password: string, input?: string | null) {
  const disableData = normalizeDisableTwoFactor({ password, code: input ?? null });
  const user = await UserModel.findById(userID).select("+passwordHash +password +twoFactor.secretEncrypted").lean();
  const currentHash = user?.passwordHash ?? user?.password ?? "";
  if (!user || !(await verifyPassword(disableData.password, currentHash)).valid) throw graphQLError("Senha inválida.", "UNAUTHENTICATED");
  if (user.twoFactor?.enabled && user.twoFactor.method === "APP" && (!disableData.code || !user.twoFactor.secretEncrypted || !validTotp(decrypt(user.twoFactor.secretEncrypted), disableData.code))) throw graphQLError("Código 2FA inválido.", "UNAUTHENTICATED");
  const updated = await UserModel.findByIdAndUpdate(userID, { $set: { "twoFactor.enabled": false, "twoFactor.method": null, "twoFactor.secretEncrypted": null, "twoFactor.recoveryCodeHashes": [] } }, { returnDocument: "after" }).lean(); return serializeUser(updated);
}

export { beginTwoFactorSetup, changePassword, completeTwoFactorSignIn, confirmTwoFactorSetup, disableTwoFactor, requestPasswordReset, resetPassword, signInSecondFactor };
