import CommentService from "./service";
import { requireAuthenticated } from "../../../services/auth/authorization";
import MediaService from "../media/service";
import { WalletService } from "../wallet/service";

const commentResolvers = {
  Query: {
    comment: async (_: unknown, { id }: { id: string }, context: any) =>
      CommentService.getById(id, context?.user?.id ?? context?.userID ?? context?.user?._id?.toString()),
    chapterComments: async (_: unknown, args: any, context: any) =>
      CommentService.listChapterComments(
        args.chapterId,
        args.sort,
        args.offset,
        args.limit,
        context.user?.id,
      ),
    commentReplies: async (_: unknown, args: any, context: any) =>
      CommentService.listReplies(
        args.commentId,
        args.offset,
        args.limit,
        context.user?.id,
      ),
  },
  Mutation: {
    createComment: async (_: unknown, args: any, context: any) => {
      const userID = requireAuthenticated(context);
      return CommentService.create(
        args.chapterId,
        args.content,
        args.parentCommentId,
        userID,
      );
    },
    editComment: async (_: unknown, args: any, context: any) => {
      const userID = requireAuthenticated(context);
      return CommentService.edit(args.commentId, args.content, userID);
    },
    deleteComment: async (_: unknown, args: any, context: any) => {
      const userID = requireAuthenticated(context);
      return CommentService.delete(args.commentId, userID);
    },
    toggleCommentLike: async (_: unknown, args: any, context: any) => {
      const userID = requireAuthenticated(context);
      return CommentService.toggleLike(args.commentId, userID);
    },
    setCommentReaction: async (_: unknown, args: any, context: any) => {
      const userID = requireAuthenticated(context);
      return CommentService.setReaction(args.commentId, args.reaction ?? null, userID);
    },
    sendCommentPoints: async (_: unknown, args: any, context: any) => {
      const userID = requireAuthenticated(context);
      return CommentService.sendPoints(args.commentId, args.amount, args.idempotencyKey, userID);
    },
    sendCommentAsset: async (_: unknown, args: any, context: any) => {
      const userID = requireAuthenticated(context);
      return CommentService.sendAsset(args.commentId, args.asset, args.amount, args.idempotencyKey, userID);
    },
  },
  CommentAuthor: {
    profilePicture: async (author: any) => author.profilePictureID
      ? (await MediaService.getReady(author.profilePictureID))?.url ?? null
      : author.profilePicture ?? null,
    publicStyle: (author: any) => WalletService.getPublicStyle(String(author._id ?? author.id)),
  },
};

export { commentResolvers };
