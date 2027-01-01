import { requireAuthenticated } from "../../../services/auth/authorization";
import { FinanceService } from "./service";

const financeResolvers = {
  Query: {
    financeMarket: () => FinanceService.getMarket(),
    myFinanceWallet: (_: unknown, __: unknown, context: any) => FinanceService.getWallet(requireAuthenticated(context)),
    myFinanceTransactions: (_: unknown, { limit }: { limit?: number }, context: any) => FinanceService.getTransactions(requireAuthenticated(context), limit),
    financePriceHistory: (_: unknown, { asset, range }: { asset: string; range: "H24" | "WEEK" | "MONTH" | "YEAR" | "ALL" }) => FinanceService.getPriceHistory(asset, range),
    financeUsdBrlRate: () => FinanceService.getUsdBrlRate(),
    adminFinanceTransactions: (_: unknown, { transactionID, limit }: { transactionID?: string | null; limit?: number }, context: any) =>
      FinanceService.getAdminTransactions(requireAuthenticated(context), transactionID, limit),
    adminFinanceSummary: (_: unknown, { from, to }: { from?: string | null; to?: string | null }, context: any) =>
      FinanceService.getAdminSummary(requireAuthenticated(context), from, to),
  },
  Mutation: {
    financeExchange: (_: unknown, { asset, direction, amount, idempotencyKey }: { asset: string; direction: "BUY" | "SELL"; amount: string; idempotencyKey: string }, context: any) =>
      FinanceService.exchange(requireAuthenticated(context), asset, direction, amount, idempotencyKey),
  },
};

export { financeResolvers };
