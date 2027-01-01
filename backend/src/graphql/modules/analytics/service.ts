import { Types } from "mongoose";

import { graphQLError } from "../../errors";
import { AnalyticsEventModel } from "./model";
import { ChapterReadingProgressModel } from "../chapter/reading-progress-model";

type AnalyticsPeriod = "TODAY" | "LAST_7_DAYS" | "LAST_30_DAYS" | "CURRENT_MONTH";

function saoPauloDateParts(date: Date) {
  const parts = new Intl.DateTimeFormat("en-US", { timeZone: "America/Sao_Paulo", year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(date);
  return Object.fromEntries(parts.filter((part) => part.type !== "literal").map((part) => [part.type, Number(part.value)])) as { year: number; month: number; day: number };
}

function saoPauloStartOfDay(date: Date) {
  const { year, month, day } = saoPauloDateParts(date);
  return new Date(`${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}T00:00:00-03:00`);
}

function dateRange(period: AnalyticsPeriod = "LAST_7_DAYS") {
  const to = new Date();
  const today = saoPauloStartOfDay(to);
  let from: Date;
  if (period === "TODAY") from = today;
  else if (period === "CURRENT_MONTH") {
    const { year, month } = saoPauloDateParts(to);
    from = new Date(`${year}-${String(month).padStart(2, "0")}-01T00:00:00-03:00`);
  } else {
    const days = period === "LAST_30_DAYS" ? 30 : 7;
    from = new Date(to.getTime() - days * 24 * 60 * 60 * 1000);
  }
  const safeDays = Math.max(1, Math.ceil((to.getTime() - from.getTime()) / (24 * 60 * 60 * 1000)));
  return { safeDays, from, to };
}

class AnalyticsService {
  static async recordPageView(path: unknown, visitorID: unknown, sessionID: unknown, durationSeconds: unknown, userID?: string | null) {
    if (typeof path !== "string" || !path.startsWith("/") || path.length > 300) return false;
    if (typeof visitorID !== "string" || !/^[\w-]{12,120}$/.test(visitorID)) return false;
    if (typeof sessionID !== "string" || !/^[\w-]{12,120}$/.test(sessionID)) return false;
    const duration = Math.min(Math.max(Math.trunc(Number(durationSeconds) || 0), 0), 86_400);
    const normalizedPath = path.trim();
    if (duration > 0) {
      const openEvent = await AnalyticsEventModel.findOne({ sessionID, path: normalizedPath, durationSeconds: 0 })
        .sort({ createdAt: -1 });
      if (openEvent) {
        openEvent.durationSeconds = duration;
        if (userID && Types.ObjectId.isValid(userID)) openEvent.user = new Types.ObjectId(userID);
        await openEvent.save();
        return true;
      }
    }
    await AnalyticsEventModel.create({
      path: normalizedPath, visitorID, sessionID, durationSeconds: duration,
      user: userID && Types.ObjectId.isValid(userID) ? userID : null,
    });
    return true;
  }

  static async getAdminAnalytics(period: AnalyticsPeriod = "LAST_7_DAYS") {
    const { safeDays, from, to } = dateRange(period);
    const match = { createdAt: { $gte: from, $lte: to } };
    const [summary, sessionRows, daily, chapterTime] = await Promise.all([
      AnalyticsEventModel.aggregate([
        { $match: match },
        { $group: { _id: null, pageViews: { $sum: 1 }, visitors: { $addToSet: "$visitorID" }, sessions: { $addToSet: "$sessionID" } } },
      ]),
      AnalyticsEventModel.aggregate([
        { $match: match },
        { $group: { _id: "$sessionID", seconds: { $sum: "$durationSeconds" } } },
      ]),
      AnalyticsEventModel.aggregate([
        { $match: match },
        { $group: { _id: { $dateToString: { format: "%Y-%m-%d", date: "$createdAt", timezone: "America/Sao_Paulo" } }, pageViews: { $sum: 1 }, visitors: { $addToSet: "$visitorID" }, sessions: { $addToSet: "$sessionID" } } },
        { $sort: { _id: 1 } },
      ]),
      ChapterReadingProgressModel.aggregate([
        { $match: { lastActivityAt: { $gte: from, $lte: to }, activeSeconds: { $gt: 0 } } },
        { $group: { _id: null, average: { $avg: "$activeSeconds" } } },
      ]),
    ]);
    const sessionSeconds = sessionRows.map((row) => Number(row.seconds ?? 0));
    const summaryRow = summary[0];
    return {
      days: safeDays,
      from: from.toISOString(),
      to: to.toISOString(),
      uniqueVisitors: summaryRow?.visitors?.length ?? 0,
      sessions: summaryRow?.sessions?.length ?? 0,
      pageViews: Number(summaryRow?.pageViews ?? 0),
      averageSessionSeconds: sessionSeconds.length ? Math.round(sessionSeconds.reduce((sum, value) => sum + value, 0) / sessionSeconds.length) : 0,
      averageChapterSeconds: Math.round(Number(chapterTime[0]?.average ?? 0)),
      daily: daily.map((row) => ({ date: row._id, uniqueVisitors: row.visitors.length, sessions: row.sessions.length, pageViews: row.pageViews })),
    };
  }
}

export default AnalyticsService;
