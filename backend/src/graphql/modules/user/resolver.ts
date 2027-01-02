import GroupService from "../group/service";
import { requireAuthenticated } from "../../../services/auth/authorization";
import UserService from "./service";
import MediaService from "../media/service";
import { WalletService } from "../wallet/service";
import { changePassword, completeTwoFactorSignIn, confirmTwoFactorSetup, disableTwoFactor, beginTwoFactorSetup, requestPasswordReset, resetPassword } from "./security-service";

function setSessionCookie(reply: any, token: string | null) {
  const sharedDomain = process.env.NODE_ENV === "production" ? "; Domain=.krakenmangas.org" : "";
  const value = token
    ? `tako_auth_token=${encodeURIComponent(token)}; Max-Age=604800; Path=/${sharedDomain}; HttpOnly; SameSite=Lax${process.env.NODE_ENV === "production" ? "; Secure" : ""}`
    : `tako_auth_token=; Max-Age=0; Path=/${sharedDomain}; HttpOnly; SameSite=Lax${process.env.NODE_ENV === "production" ? "; Secure" : ""}`;
  reply.header("Set-Cookie", value);
}

const userResolvers = {
  Query: {
    myShopInventory: (_: unknown, __: unknown, context: any) => WalletService.getWallet(requireAuthenticated(context)),
    publicShopStyle: (_: unknown, { userID }: { userID: string }) => WalletService.publicStyleForUser(userID),
    me: (_: unknown, __: unknown, context: any) =>
      UserService.getAuthenticatedUser(requireAuthenticated(context)),
    usernameAvailable: (_: unknown, { username }: { username: string }) =>
      UserService.usernameAvailable(username),
    emailAvailable: (_: unknown, { email }: { email: string }) =>
      UserService.emailAvailable(email),
    user: (_: unknown, { username }: any) => UserService.getByUsername(username),
  },
  Mutation: {
    purchaseShopItem: (_: unknown, { itemID }: { itemID: string }, context: any) => WalletService.purchaseItem(requireAuthenticated(context), itemID),
    setShopItemEquipped: (_: unknown, { itemID, type, equipped }: { itemID?: string | null; type: "fontStyle" | "fontColor" | "animation" | "frame"; equipped: boolean }, context: any) =>
      WalletService.setEquipped(requireAuthenticated(context), equipped ? itemID ?? null : null, type),
    signUp: async (_: unknown, { data }: any, context: any) => {
      const payload = await UserService.signUp(data);
      setSessionCookie(context.reply, payload.token);
      return payload;
    },
    signIn: async (_: unknown, { data }: any, context: any) => {
      const payload = await UserService.signIn(data);
      setSessionCookie(context.reply, payload.token ?? null);
      return payload;
    },
    completeTwoFactorSignIn: async (_: unknown, { challengeID, code, recoveryCode }: any, context: any) => { const payload = await completeTwoFactorSignIn(challengeID, code, recoveryCode); setSessionCookie(context.reply, payload.token); return payload; },
    requestPasswordReset: (_: unknown, { login }: any) => requestPasswordReset(login),
    resetPassword: (_: unknown, { token, newPassword, confirmPassword, twoFactorCode }: any) => resetPassword(token, newPassword, confirmPassword, twoFactorCode),
    changePassword: (_: unknown, { currentPassword, newPassword, confirmPassword, twoFactorCode }: any, context: any) => changePassword(requireAuthenticated(context), currentPassword, newPassword, confirmPassword, twoFactorCode),
    beginTwoFactorSetup: (_: unknown, { method }: any, context: any) => beginTwoFactorSetup(requireAuthenticated(context), method),
    confirmTwoFactorSetup: (_: unknown, { code }: any, context: any) => confirmTwoFactorSetup(requireAuthenticated(context), code),
    disableTwoFactor: (_: unknown, { password, code }: any, context: any) => disableTwoFactor(requireAuthenticated(context), password, code),
    signOut: async (_: unknown, __: unknown, context: any) => {
      if (context.user?.id) await UserService.revokeSession(context.user.id);
      setSessionCookie(context.reply, null);
      return true;
    },
    updateMyProfile: (_: unknown, { data }: any, context: any) => UserService.updateProfile(requireAuthenticated(context), data),
    toggleUserFollow: (_: unknown, { userID }: { userID: string }, context: any) =>
      UserService.toggleFollow(userID, requireAuthenticated(context)),
  },
  User: {
    id: (parent: any) => parent._id?.toString() ?? parent.id?.toString(),
    groups: (parent: any) => GroupService.getByOwnerID(parent._id ?? parent.id),
    profileStats: (parent: any) => UserService.getProfileStats(String(parent._id ?? parent.id)),
    followedByMe: (parent: any, _: unknown, context: any) =>
      UserService.isFollowedBy(String(parent._id ?? parent.id), context.user?.id ?? null),
    recentReadMangas: (parent: any, { limit }: { limit?: number }) => UserService.getRecentReadMangas(String(parent._id ?? parent.id), limit),
    profilePicture: async (parent: any) => parent.profilePictureID ? (await MediaService.getReady(parent.profilePictureID))?.url : parent.profilePicture ?? null,
    profilePictureMedia: (parent: any) => parent.profilePictureID ? MediaService.getReady(parent.profilePictureID) : null,
  },
};

export { userResolvers };
