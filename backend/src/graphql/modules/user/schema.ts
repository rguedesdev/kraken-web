const userTypeDefs = /* GraphQL */ `
  type Query {
    me: User
    myShopInventory: ShopInventory!
    publicShopStyle(userID: ID!): PublicShopStyle!
    usernameAvailable(username: String!): Boolean!
    emailAvailable(email: String!): Boolean!
    user(username: String!): User
  }

  type Mutation {
    signUp(data: SignUpInput!): AuthPayload!
    signIn(data: SignInInput!): AuthPayload!
    completeTwoFactorSignIn(challengeID: String!, code: String, recoveryCode: String): AuthPayload!
    requestPasswordReset(login: String!): Boolean!
    resetPassword(token: String!, newPassword: String!, confirmPassword: String!, twoFactorCode: String): Boolean!
    changePassword(currentPassword: String!, newPassword: String!, confirmPassword: String!, twoFactorCode: String): Boolean!
    beginTwoFactorSetup(method: TwoFactorMethod!): TwoFactorSetup!
    confirmTwoFactorSetup(code: String!): User!
    disableTwoFactor(password: String!, code: String): User!
    signOut: Boolean!
    updateMyProfile(data: UpdateProfileInput!): User!
    toggleUserFollow(userID: ID!): UserFollowResult!
    purchaseShopItem(itemID: ID!): ShopInventory!
    setShopItemEquipped(itemID: ID, type: ShopItemType!, equipped: Boolean!): ShopInventory!
  }

  enum UserPlan {
    FREE
    PREMIUM
    VIP
  }

  enum ShopItemType { fontStyle fontColor animation frame }
  type ShopTransaction { id: ID!, type: String!, amount: Int!, description: String!, itemId: String, createdAt: String! }
  type ShopEquippedItems { fontStyle: String, fontColor: String, animation: String, frame: String }
  type ShopInventory { balance: Int!, ownedItemIds: [String!]!, equipped: ShopEquippedItems!, transactions: [ShopTransaction!]! }
  type PublicShopStyle { equipped: ShopEquippedItems! }

  enum AccountType {
    MEMBER
    HADES
  }

  enum SubscriptionStatus {
    NONE
    TRIALING
    ACTIVE
    PAST_DUE
    CANCELED
    EXPIRED
  }

  type UserSubscription {
    plan: UserPlan!
    status: SubscriptionStatus!
    startedAt: String
    expiresAt: String
    renewalAt: String
    autoRenew: Boolean!
    source: String
  }

  type UserPreferences { showAdultContent: Boolean! }
  enum TwoFactorMethod { APP EMAIL }
  type UserTwoFactor { enabled: Boolean!, method: TwoFactorMethod }
  type TwoFactorSetup { method: TwoFactorMethod!, secret: String, otpauthURI: String, recoveryCodes: [String!]! }
  type UserProfileStats {
    mangasRead: Int!
    chaptersRead: Int!
    comments: Int!
    likes: Int!
    followers: Int!
  }
  type UserFollowResult { followed: Boolean! followers: Int! }
  type UserRecentReadManga { id: ID!, title: String!, mangaCover: String, lastReadAt: String! }
  type UserSocialMedias {
    site: String
    discord: String
    telegram: String
    x: String
    instagram: String
    facebook: String
    youtube: String
    tiktok: String
    bluesky: String
  }
  type UserTrackers {
    myanimelist: String
    anilist: String
    animeplanet: String
    anidb: String
  }

  type User {
    id: ID!
    name: String!
    username: String!
    email: String
    profilePicture: String
    profilePictureMedia: Media
    accountType: AccountType!
    subscription: UserSubscription!
    preferences: UserPreferences!
    twoFactor: UserTwoFactor!
    profileStats: UserProfileStats!
    socialMedias: UserSocialMedias!
    trackers: UserTrackers!
    followedByMe: Boolean!
    recentReadMangas(limit: Int = 6): [UserRecentReadManga!]!
    groups: [Group!]!
  }

  type AuthPayload { user: User!, token: String, requiresTwoFactor: Boolean!, challengeID: String, twoFactorMethod: TwoFactorMethod }

  input SignUpInput {
    name: String!
    username: String!
    email: String!
    password: String!
    confirmPassword: String!
  }

  input SignInInput {
    login: String!
    password: String!
  }
  input UserSocialMediasInput {
    site: String
    discord: String
    telegram: String
    x: String
    instagram: String
    facebook: String
    youtube: String
    tiktok: String
    bluesky: String
  }
  input UserTrackersInput { myanimelist: String anilist: String animeplanet: String anidb: String }
  input UpdateProfileInput {
    name: String
    username: String
    email: String
    profilePictureID: ID
    removeProfilePicture: Boolean
    showAdultContent: Boolean
    socialMedias: UserSocialMediasInput
    trackers: UserTrackersInput
  }
`;

export { userTypeDefs };
