import { requireAuthenticated } from "../../../services/auth/authorization";
import NotificationService from "./service";

const notificationResolvers = {
  Query: {
    notifications: (_: unknown, { limit }: { limit: number }, context: any) =>
      NotificationService.list(requireAuthenticated(context), limit),
    unreadNotificationCount: (_: unknown, __: unknown, context: any) =>
      NotificationService.countUnread(requireAuthenticated(context)),
  },
  Mutation: {
    markNotificationRead: (_: unknown, { id }: { id: string }, context: any) =>
      NotificationService.markRead(requireAuthenticated(context), id),
    markAllNotificationsRead: (_: unknown, __: unknown, context: any) =>
      NotificationService.markAllRead(requireAuthenticated(context)),
  },
  Notification: {
    id: (notification: any) => String(notification._id ?? notification.id),
    readAt: (notification: any) => notification.readAt?.toISOString?.() ?? null,
    createdAt: (notification: any) => notification.createdAt?.toISOString?.() ?? String(notification.createdAt ?? ""),
  },
};

export { notificationResolvers };
