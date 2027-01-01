const commentTypeDefs = /* GraphQL */ `
  enum CommentSort {
    NEWEST
    OLDEST
    MOST_LIKED
  }
  enum CommentReaction { LIKE DISLIKE }

  type CommentAuthor {
    id: ID!
    name: String!
    username: String!
    profilePicture: String
    publicStyle: PublicShopStyle!
  }

  type Comment {
    id: ID!
    content: String!
    author: CommentAuthor!
    parentCommentId: ID
    createdAt: String!
    updatedAt: String!
    edited: Boolean!
    deleted: Boolean!
    likeCount: Int!
    dislikeCount: Int!
    likedByMe: Boolean!
    myReaction: CommentReaction
    replyCount: Int!
    pointsReceived: Int!
    digitalAssetTips: [CommentAssetTip!]!
  }

  type CommentAssetTip { asset: String!, amount: Float! }

  type CommentConnection {
    items: [Comment!]!
    totalCount: Int!
    nextOffset: Int
  }

  type CommentLikeResult {
    commentId: ID!
    liked: Boolean!
    likeCount: Int!
  }

  extend type Query {
    comment(id: ID!): Comment
    chapterComments(
      chapterId: ID!
      sort: CommentSort = NEWEST
      offset: Int = 0
      limit: Int = 10
    ): CommentConnection!

    commentReplies(
      commentId: ID!
      offset: Int = 0
      limit: Int = 5
    ): CommentConnection!
  }

  extend type Mutation {
    createComment(chapterId: ID!, content: String!, parentCommentId: ID): Comment!
    editComment(commentId: ID!, content: String!): Comment!
    deleteComment(commentId: ID!): Comment!
    toggleCommentLike(commentId: ID!): CommentLikeResult!
    setCommentReaction(commentId: ID!, reaction: CommentReaction): CommentReactionResult!
    sendCommentPoints(commentId: ID!, amount: Int!, idempotencyKey: String!): CommentSupportResult!
    sendCommentAsset(commentId: ID!, asset: String!, amount: String!, idempotencyKey: String!): CommentSupportResult!
  }

  type CommentSupportResult { id: ID!, kind: String!, amount: Float!, asset: String, createdAt: String! }
  type CommentReactionResult { likeCount: Int!, dislikeCount: Int!, myReaction: CommentReaction }
`;

export { commentTypeDefs };
