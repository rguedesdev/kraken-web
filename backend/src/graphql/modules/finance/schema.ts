const financeTypeDefs = /* GraphQL */ `
  enum FinanceSwapDirection { BUY SELL TRANSFER RECEIVE }
  type FinanceAsset { symbol: String!, name: String!, totalSupply: String!, maxSupply: String!, price: String!, pairPrice: String!, liquidity: String!, volume24h: String!, holders: Int! }
  type FinanceBalance { asset: String!, amount: String! }
  type FinanceWallet { balances: [FinanceBalance!]! }
  type FinanceLedgerEntry { id: ID!, type: String!, direction: FinanceSwapDirection!, asset: String!, amount: String!, quoteAsset: String!, quoteAmount: String!, price: String!, sequence: Int!, hash: String!, transactionKind: String!, feeRate: Float!, feeAmount: Float!, feeCurrency: String!, providerFeeRate: Float!, providerFeeAmount: Float!, providerFeeCurrency: String!, paymentProvider: String!, providerTransactionId: String, createdAt: String! }
  type AdminFinanceFeeTotal { currency: String!, totalFees: Float!, providerFees: Float!, platformFees: Float! }
  type AdminFinanceTreasuryBalance { currency: String!, amount: String! }
  type AdminFinanceSummary { transactionCount: Int!, feeTotals: [AdminFinanceFeeTotal!]!, treasuryBalances: [AdminFinanceTreasuryBalance!]! }
  type FinancePricePoint { timestamp: String!, price: String! }
  enum FinanceChartRange { H24 WEEK MONTH YEAR ALL }

  extend type Query {
    financeMarket: [FinanceAsset!]!
    myFinanceWallet: FinanceWallet!
    myFinanceTransactions(limit: Int = 20): [FinanceLedgerEntry!]!
    financePriceHistory(asset: String!, range: FinanceChartRange!): [FinancePricePoint!]!
    financeUsdBrlRate: Float!
    adminFinanceTransactions(transactionID: ID, limit: Int = 50): [FinanceLedgerEntry!]!
    adminFinanceSummary(from: String, to: String): AdminFinanceSummary!
  }

  extend type Mutation {
    financeExchange(asset: String!, direction: FinanceSwapDirection!, amount: String!, idempotencyKey: String!): FinanceLedgerEntry!
  }
`;

export { financeTypeDefs };
