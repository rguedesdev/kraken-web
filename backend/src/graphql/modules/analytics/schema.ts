const analyticsTypeDefs = /* GraphQL */ `
  enum AnalyticsPeriod { TODAY LAST_7_DAYS LAST_30_DAYS CURRENT_MONTH }
  type AdminAnalyticsDay { date: String!, uniqueVisitors: Int!, sessions: Int!, pageViews: Int! }
  type AdminAnalytics {
    days: Int!
    from: String!
    to: String!
    uniqueVisitors: Int!
    sessions: Int!
    pageViews: Int!
    averageSessionSeconds: Int!
    averageChapterSeconds: Int!
    daily: [AdminAnalyticsDay!]!
  }

  extend type Query { adminAnalytics(period: AnalyticsPeriod = LAST_7_DAYS): AdminAnalytics! }
  extend type Mutation { recordAnalyticsPageView(path: String!, visitorID: String!, sessionID: String!, durationSeconds: Int = 0): Boolean! }
`;

export { analyticsTypeDefs };
