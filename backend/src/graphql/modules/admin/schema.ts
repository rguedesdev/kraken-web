const adminTypeDefs = /* GraphQL */ `
  extend type Query {
    adminDashboard: AdminDashboard!
    adminGroups: [AdminGroup!]!
    adminMangas: [AdminManga!]!
    adminMangaChangeRequests: [MangaChangeRequest!]!
    adminDeletionRequests: [AdminDeletionRequest!]!
  }

  extend type Mutation {
    adminDeleteManga(id: ID!): Boolean!
    adminDeleteChapter(id: ID!): Boolean!
    requestDeletion(targetType: DeletionTargetType!, targetID: ID!, justification: String!): AdminDeletionRequest!
    adminReviewDeletionRequest(id: ID!, approve: Boolean!, note: String): AdminDeletionRequest!
    adminUpdateGroup(id: ID!, name: String!, description: String!): AdminGroup!
    adminSetGroupSuspended(id: ID!, suspended: Boolean!): AdminGroup!
    adminDeleteGroup(id: ID!): Boolean!
    adminReviewMangaChangeRequest(id: ID!, approve: Boolean!, note: String): MangaChangeRequest!
  }

  type AdminDashboard {
    users: Int!
    groups: Int!
    mangas: Int!
    popularShopItems: [AdminShopItemPopularity!]!
  }

  type AdminShopItemPopularity {
    itemId: String!
    buyers: Int!
  }

  type AdminGroup {
    id: ID!
    name: String!
    description: String!
    country: String!
    suspended: Boolean!
    ownerName: String!
    ownerUsername: String!
  }

  type AdminManga {
    id: ID!
    title: String!
    description: String!
    mangaka: String!
    aliases: [String!]!
    genders: [String!]!
    demographics: [String!]!
    trackers: MangaTrackers
    mangaCover: String
    mangaCoverID: ID
    mangaCoverMedia: Media
    isAdult: Boolean!
  }

  enum DeletionTargetType { MANGA CHAPTER }
  enum DeletionRequestStatus { PENDING APPROVED REJECTED }
  type AdminDeletionRequest {
    id: ID!
    targetType: DeletionTargetType!
    targetID: ID!
    mangaID: ID!
    mangaTitle: String!
    chapterNumber: Float
    chapterTitle: String
    groupID: ID!
    groupName: String!
    requesterName: String!
    requesterUsername: String!
    justification: String!
    status: DeletionRequestStatus!
    createdAt: String!
    reviewNote: String
  }
`;

export { adminTypeDefs };
