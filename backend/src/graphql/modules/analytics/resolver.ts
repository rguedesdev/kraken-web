import { requireAuthenticated } from "../../../services/auth/authorization";
import { UserModel } from "../user/model";
import { graphQLError } from "../../errors";
import AnalyticsService from "./service";

const analyticsResolvers = {
  Query: {
    adminAnalytics: (_: unknown, { period }: { period: "TODAY" | "LAST_7_DAYS" | "LAST_30_DAYS" | "CURRENT_MONTH" }, context: any) => {
      const userID = requireAuthenticated(context);
      return UserModel.findById(userID).select("accountType").lean().then((user) => {
        if (user?.accountType !== "HADES") throw graphQLError("Apenas administradores podem acessar as métricas.", "FORBIDDEN");
        return AnalyticsService.getAdminAnalytics(period);
      });
    },
  },
  Mutation: {
    recordAnalyticsPageView: (_: unknown, args: any, context: any) =>
      AnalyticsService.recordPageView(args.path, args.visitorID, args.sessionID, args.durationSeconds, context?.user?.id ?? context?.userID ?? null),
  },
};

export { analyticsResolvers };
