const notificationTypeDefs = /* GraphQL */ `
  enum NotificationType { COMMENT_REPLY LIBRARY_CHAPTER GROUP_CLAIM_APPROVED GROUP_CLAIM_REJECTED }

  type Notification {
    id: ID!
    type: NotificationType!
    title: String!
    message: String!
    href: String!
    readAt: String
    createdAt: String!
  }

  extend type Query {
    notifications(limit: Int = 20): [Notification!]!
    unreadNotificationCount: Int!
  }

  extend type Mutation {
    markNotificationRead(id: ID!): Boolean!
    markAllNotificationsRead: Int!
  }
`;

export { notificationTypeDefs };
