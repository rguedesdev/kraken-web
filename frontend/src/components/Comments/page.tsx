"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useRef, useState, type CSSProperties } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { BiChat, BiDislike, BiLike } from "react-icons/bi";
import { FiLoader, FiMessageCircle, FiMoreHorizontal, FiTrash2 } from "react-icons/fi";
import { GoCommentDiscussion } from "react-icons/go";
import { RiTokenSwapLine } from "react-icons/ri";

import { useUser } from "@/context/UserContext";
import { useToast } from "@/context/ToastContext";
import { useShopInventory } from "@/hooks/useShopInventory";
import { graphqlRequest } from "@/lib/graphql";
import { SHOP_INVENTORY_EVENT, SHOP_ITEMS } from "@/lib/otamart";
import { AvatarFrame, hasAvatarFrameOverlay } from "@/components/AvatarFrame/page";
import { ShopTextContent } from "@/components/ShopTextContent/page";
import styles from "./comments.module.css";

const COMMENT_FIELDS = `
  id content parentCommentId createdAt updatedAt edited deleted
  likeCount dislikeCount likedByMe myReaction replyCount pointsReceived digitalAssetTips { asset amount }
  author { id name username profilePicture publicStyle { equipped { fontStyle fontColor animation frame } } }
`;
const commentSchema = z.object({ content: z.string().trim().min(1, "Escreva algo antes de publicar.").max(2000, "O comentário pode ter no máximo 2000 caracteres.") }).strict();

type Sort = "NEWEST" | "OLDEST" | "MOST_LIKED";

interface User {
  id: string;
  name: string;
  username: string;
  profilePicture?: string | null;
  publicStyle?: { equipped?: { fontStyle?: string | null; fontColor?: string | null; animation?: string | null; frame?: string | null } | null } | null;
}

interface Comment {
  id: string;
  content: string;
  parentCommentId?: string | null;
  createdAt: string;
  updatedAt: string;
  edited: boolean;
  deleted: boolean;
  likeCount: number;
  dislikeCount: number;
  likedByMe: boolean;
  myReaction: "LIKE" | "DISLIKE" | null;
  replyCount: number;
  pointsReceived: number;
  digitalAssetTips: { asset: string; amount: number }[];
  author: User;
}

interface Connection {
  items: Comment[];
  totalCount: number;
  nextOffset?: number | null;
}

function errorMessage(error: unknown) {
  return error instanceof Error ? error.message : "Algo deu errado. Tente novamente.";
}

function timeAgo(value: string) {
  const timestamp = new Date(value).getTime();
  const seconds = Math.round((timestamp - Date.now()) / 1000);
  const formatter = new Intl.RelativeTimeFormat("pt-BR", { numeric: "auto" });
  const ranges: Array<[Intl.RelativeTimeFormatUnit, number]> = [
    ["year", 31_536_000],
    ["month", 2_592_000],
    ["day", 86_400],
    ["hour", 3_600],
    ["minute", 60],
  ];
  for (const [unit, size] of ranges) {
    if (Math.abs(seconds) >= size) return formatter.format(Math.round(seconds / size), unit);
  }
  return formatter.format(seconds, "second");
}

function renderCommentContent(content: string, isReply: boolean) {
  if (!isReply) return content;
  const match = content.match(/^(@[\w.-]+)(\s|$)([\s\S]*)$/);
  if (!match) return content;
  return <><span className={styles.replyMention}>{match[1]}</span>{match[2]}{match[3]}</>;
}

function initials(user?: User | null) {
  return (user?.name || user?.username || "?")
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0])
    .join("")
    .toUpperCase();
}

function Avatar({ user, size = "normal", frame, frameGradient }: { user?: User | null; size?: "normal" | "small" | "composer"; frame?: string; frameGradient?: string }) {
  const frameStyle = frameGradient && !hasAvatarFrameOverlay(frame) ? { "--shop-frame-gradient": frameGradient } as CSSProperties : undefined;
  const sizeClass = size === "composer" ? styles.composerAvatar : styles[size];
  return (
    <AvatarFrame frame={frame}>
      {user?.profilePicture ? (
        // User-uploaded URLs are runtime data, so a regular img avoids coupling to Next image hosts.
        // eslint-disable-next-line @next/next/no-img-element
        <img className={`${styles.avatar} ${sizeClass}`} data-frame={hasAvatarFrameOverlay(frame) ? undefined : frame} style={frameStyle} src={user.profilePicture} alt="" />
      ) : (
        <span className={`${styles.avatar} ${styles.avatarFallback} ${sizeClass}`} data-frame={hasAvatarFrameOverlay(frame) ? undefined : frame} style={frameStyle} aria-hidden="true">
          {initials(user)}
        </span>
      )}
    </AvatarFrame>
  );
}

function Composer({
  user,
  frame,
  frameGradient,
  autoFocus = false,
  initialValue = "",
  placeholder = "Escreva um comentário…",
  submitLabel = "Comentar",
  animated = false,
  onCancel,
  onSubmit,
}: {
  user: User;
  frame?: string;
  frameGradient?: string;
  autoFocus?: boolean;
  initialValue?: string;
  placeholder?: string;
  submitLabel?: string;
  animated?: boolean;
  onCancel?: () => void;
  onSubmit: (content: string) => Promise<void>;
}) {
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const { register, handleSubmit, watch, reset, formState: { errors } } = useForm<z.infer<typeof commentSchema>>({
    resolver: zodResolver(commentSchema), mode: "onTouched", defaultValues: { content: initialValue },
  });
  const content = watch("content");
  const normalized = content.trim();

  async function submit({ content: normalizedContent }: z.infer<typeof commentSchema>) {
    if (submitting) return;
    setSubmitting(true);
    setError("");
    try {
      await onSubmit(normalizedContent);
      reset({ content: "" });
    } catch (submitError) {
      setError(errorMessage(submitError));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form className={`${styles.composer} ${animated ? styles.composerEnter : ""}`} autoComplete="off" noValidate onSubmit={handleSubmit(submit)}>
      <Avatar user={user} size="composer" frame={frame} frameGradient={frameGradient} />
      <div className={styles.composerBody}>
        <div className={styles.textareaWrap}>
          <textarea
            autoFocus={autoFocus}
            maxLength={2000}
            rows={initialValue ? 3 : 2}
            autoComplete="off"
            aria-invalid={Boolean(errors.content)}
            {...register("content")}
            placeholder={placeholder}
            aria-label={placeholder}
          />
        </div>
        {(errors.content?.message || error) && <p className={styles.inlineError} role="alert">{errors.content?.message ?? error}</p>}
        <div className={styles.composerFooter}>
          <div className={styles.composerStatus}>
            <span className={normalized.length > 1850 ? styles.characterWarning : styles.characterCount} aria-live="polite">
              {content.length}/2000
            </span>
          </div>
          <div className={styles.composerActions}>
            {onCancel && (
              <button type="button" className={styles.textButton} onClick={onCancel} disabled={submitting}>
                Cancelar
              </button>
            )}
            <button className={styles.primaryButton} disabled={!normalized || submitting}>
              {submitting && <FiLoader className={styles.spinner} aria-hidden="true" />}
              {submitting ? "Enviando" : submitLabel}
            </button>
          </div>
        </div>
      </div>
    </form>
  );
}

function CommentItem({
  comment: initialComment,
  chapterId,
  currentUser,
  token,
  isReply = false,
  onDeleted,
  equippedFrame,
  equippedFont,
  equippedAnimation,
  equippedFrameGradient,
  equippedFontColor,
  pointsBalance = 0,
  assetBalances = {},
  autoOpenReplies = false,
  targetReplyId,
}: {
  comment: Comment;
  chapterId: string;
  currentUser: User | null;
  token: string | null;
  isReply?: boolean;
  onDeleted?: (comment: Comment) => void;
  equippedFrame?: string;
  equippedFont?: string;
  equippedAnimation?: string;
  equippedFrameGradient?: string;
  equippedFontColor?: { id: string; gradient?: string; color?: string; glow?: string };
  pointsBalance?: number;
  assetBalances?: Record<string, number>;
  autoOpenReplies?: boolean;
  targetReplyId?: string;
}) {
  const [comment, setComment] = useState(initialComment);
  const [menuOpen, setMenuOpen] = useState(false);
  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false);
  const [deletePending, setDeletePending] = useState(false);
  const [editing, setEditing] = useState(false);
  const [replying, setReplying] = useState(false);
  const [reactionPending, setReactionPending] = useState(false);
  const [supportModal, setSupportModal] = useState<"POINTS" | "ASSET" | null>(null);
  const [supportAmount, setSupportAmount] = useState("");
  const [availablePoints, setAvailablePoints] = useState(pointsBalance);
  const [availableAssets] = useState(assetBalances);
  const [supportAsset, setSupportAsset] = useState("OTK");
  const [supportPending, setSupportPending] = useState(false);
  const [repliesOpen, setRepliesOpen] = useState(false);
  const [replies, setReplies] = useState<Comment[]>([]);
  const [repliesOffset, setRepliesOffset] = useState<number | null>(0);
  const [repliesLoading, setRepliesLoading] = useState(false);
  const [repliesError, setRepliesError] = useState("");
  const { showError, showToast } = useToast();
  useEffect(() => setAvailablePoints(pointsBalance), [pointsBalance]);
  const availableAssetBalance = availableAssets[supportAsset] ?? 0;
  const isOwner = Boolean(currentUser?.id && comment.author?.id && currentUser.id === comment.author.id);
  const publicStyle = comment.author.publicStyle?.equipped;
  const authorFrameItem = SHOP_ITEMS.find((item) => item.id === publicStyle?.frame);
  const authorFontItem = SHOP_ITEMS.find((item) => item.id === publicStyle?.fontStyle);
  const authorAnimationItem = SHOP_ITEMS.find((item) => item.id === publicStyle?.animation);
  const authorFontColorItem = SHOP_ITEMS.find((item) => item.id === publicStyle?.fontColor);
  const authorFrame = authorFrameItem?.className;
  const authorFont = authorFontItem?.className;
  const authorAnimation = authorAnimationItem?.className;
  const authorFrameGradient = authorFrameItem?.gradient;
  const authorFontColor = authorFontColorItem ? { id: authorFontColorItem.id, gradient: authorFontColorItem.gradient, color: authorFontColorItem.color, glow: authorFontColorItem.glow } : undefined;
  const authorNameStyle = authorFontColor ? {
    ...(authorFontColor.gradient ? { "--shop-text-gradient": authorFontColor.gradient } : {}),
    ...(authorFontColor.color ? { color: authorFontColor.color, WebkitTextFillColor: authorFontColor.color } : {}),
    ...(authorFontColor.glow ? { textShadow: authorFontColor.glow } : {}),
  } as CSSProperties : undefined;
  const composerFrame = currentUser?.id === comment.author.id ? authorFrame : equippedFrame;
  const composerFrameGradient = currentUser?.id === comment.author.id ? authorFrameGradient : equippedFrameGradient;
  const replyParentId = comment.id;

  useEffect(() => setComment(initialComment), [initialComment]);

  async function setReaction(nextReaction: "LIKE" | "DISLIKE") {
    if (!currentUser || reactionPending || comment.deleted) return;
    const previous = comment;
    const reaction = comment.myReaction === nextReaction ? null : nextReaction;
    setReactionPending(true);
    setComment((value) => ({
      ...value,
      myReaction: reaction,
      likedByMe: reaction === "LIKE",
      likeCount: Math.max(0, value.likeCount + (reaction === "LIKE" ? 1 : 0) - (value.myReaction === "LIKE" ? 1 : 0)),
      dislikeCount: Math.max(0, value.dislikeCount + (reaction === "DISLIKE" ? 1 : 0) - (value.myReaction === "DISLIKE" ? 1 : 0)),
    }));
    try {
      const data = await graphqlRequest<{
        setCommentReaction: { likeCount: number; dislikeCount: number; myReaction: "LIKE" | "DISLIKE" | null };
      }>(
        `mutation SetCommentReaction($commentId: ID!, $reaction: CommentReaction) {
          setCommentReaction(commentId: $commentId, reaction: $reaction) { likeCount dislikeCount myReaction }
        }`,
        { commentId: comment.id, reaction },
        token,
      );
      setComment((value) => ({ ...value, ...data.setCommentReaction, likedByMe: data.setCommentReaction.myReaction === "LIKE" }));
    } catch {
      setComment(previous);
    } finally {
      setReactionPending(false);
    }
  }

  function openSupport(kind: "POINTS" | "ASSET") {
    if (!currentUser || comment.deleted) return;
    setSupportAmount("");
    setSupportModal(kind);
  }

  async function sendSupport() {
    if (!currentUser || !supportModal || supportPending) return;
    const amount = supportAmount.replace(",", ".").trim();
    if (!amount || Number(amount) <= 0) return;
    if (supportModal === "POINTS" && Math.trunc(Number(amount)) > availablePoints) {
      showToast("Você não possui Otaku Points suficientes.", "error");
      return;
    }
    setSupportPending(true);
    try {
      const idempotencyKey = globalThis.crypto.randomUUID();
      if (supportModal === "POINTS") {
        const data = await graphqlRequest<{ sendCommentPoints: { amount: number } }>(
          `mutation SendCommentPoints($commentId: ID!, $amount: Int!, $idempotencyKey: String!) { sendCommentPoints(commentId: $commentId, amount: $amount, idempotencyKey: $idempotencyKey) { amount } }`,
          { commentId: comment.id, amount: Math.trunc(Number(amount)), idempotencyKey }, token,
        );
        setComment((value) => ({ ...value, pointsReceived: value.pointsReceived + data.sendCommentPoints.amount }));
        setAvailablePoints((value) => Math.max(0, value - data.sendCommentPoints.amount));
        window.dispatchEvent(new Event(SHOP_INVENTORY_EVENT));
        showToast("Otaku Points enviados ao comentário.", "success");
      }
      setSupportModal(null);
      setSupportAmount("");
    } catch (supportError) {
      showError(supportError, "Não foi possível enviar o apoio.");
    } finally {
      setSupportPending(false);
    }
  }

  function adjustSupportAmount(delta: number) {
    const current = Number(supportAmount.replace(",", ".")) || 0;
    const step = 1;
    const nextValue = current + delta * step;
    const next = supportModal === "POINTS"
      ? Math.min(availablePoints, Math.max(0, nextValue))
      : Math.max(0, nextValue);
    setSupportAmount(String(Math.trunc(next)));
  }

  function clearSupportAmountSelection() {
    const activeElement = document.activeElement;
    if (activeElement instanceof HTMLInputElement) {
      activeElement.setSelectionRange(activeElement.value.length, activeElement.value.length);
      activeElement.blur();
    }
    window.getSelection()?.removeAllRanges();
  }

  const loadReplies = useCallback(async (offset = 0) => {
    setRepliesLoading(true);
    setRepliesError("");
    try {
      const data = await graphqlRequest<{ commentReplies: Connection }>(
        `query Replies($commentId: ID!, $offset: Int!) {
          commentReplies(commentId: $commentId, offset: $offset, limit: 5) {
            items { ${COMMENT_FIELDS} } totalCount nextOffset
          }
        }`,
        { commentId: comment.id, offset },
        token,
      );
      setReplies((current) => {
        const combined = offset === 0 ? data.commentReplies.items : [...current, ...data.commentReplies.items];
        return combined.filter((item, index) => combined.findIndex((candidate) => candidate.id === item.id) === index);
      });
      setRepliesOffset(data.commentReplies.nextOffset ?? null);
      setComment((current) => ({ ...current, replyCount: data.commentReplies.totalCount }));
      setRepliesOpen(true);
    } catch (loadError) {
      setRepliesError(errorMessage(loadError));
    } finally {
      setRepliesLoading(false);
    }
  }, [comment.id, token]);

  useEffect(() => {
    if (autoOpenReplies && !repliesOpen) void loadReplies(0);
  }, [autoOpenReplies, loadReplies, repliesOpen]);

  useEffect(() => {
    if (!targetReplyId || !replies.some((reply) => reply.id === targetReplyId)) return;
    window.requestAnimationFrame(() => document.getElementById(`comment-${targetReplyId}`)?.scrollIntoView({ behavior: "smooth", block: "center" }));
  }, [replies, targetReplyId]);

  async function addReply(content: string) {
    const data = await graphqlRequest<{ createComment: Comment }>(
      `mutation Reply($chapterId: ID!, $parentId: ID!, $content: String!) {
        createComment(chapterId: $chapterId, parentCommentId: $parentId, content: $content) {
          ${COMMENT_FIELDS}
        }
      }`,
      { chapterId, parentId: replyParentId, content },
      token,
    );
    if (comment.replyCount > 0 && replies.length === 0) {
      // Preserve immediate feedback while also hydrating replies that were still collapsed.
      await loadReplies(0);
      setReplies((current) =>
        current.some((reply) => reply.id === data.createComment.id)
          ? current
          : [...current, data.createComment],
      );
    } else {
      setReplies((current) => [...current, data.createComment]);
      setComment((current) => ({ ...current, replyCount: current.replyCount + 1 }));
      setRepliesOpen(true);
    }
    setReplying(false);
  }

  async function edit(content: string) {
    const data = await graphqlRequest<{ editComment: Comment }>(
      `mutation EditComment($commentId: ID!, $content: String!) {
        editComment(commentId: $commentId, content: $content) { ${COMMENT_FIELDS} }
      }`,
      { commentId: comment.id, content },
      token,
    );
    setComment(data.editComment);
    setEditing(false);
  }

  function remove() {
    if (!isOwner) return;
    setMenuOpen(false);
    setDeleteConfirmOpen(true);
  }

  async function confirmRemove() {
    if (deletePending || !isOwner) return;
    setDeletePending(true);
    try {
      const data = await graphqlRequest<{ deleteComment: Comment }>(
        `mutation DeleteComment($commentId: ID!) {
          deleteComment(commentId: $commentId) { ${COMMENT_FIELDS} }
        }`,
        { commentId: comment.id },
        token,
      );
      setDeleteConfirmOpen(false);
      if (comment.replyCount > 0 && !isReply) setComment(data.deleteComment);
      else onDeleted?.(data.deleteComment);
    } catch (deleteError) {
      setDeleteConfirmOpen(false);
      showError(deleteError, "Não foi possível excluir este comentário. Tente novamente.");
    } finally {
      setDeletePending(false);
    }
  }

  return (
    <article id={`comment-${comment.id}`} className={`${styles.comment} ${isReply ? styles.reply : ""}`}>
      <Avatar user={comment.author} size={isReply ? "small" : "normal"} frame={authorFrame} frameGradient={authorFrameGradient} />
      <div className={styles.commentBody}>
        <header className={styles.commentHeader}>
          <div className={styles.identity}>
            <strong><Link className={styles.identityName} data-font={authorFont} data-animation={authorAnimation} data-font-color={authorFontColor?.gradient ? authorFontColor.id : undefined} data-text={comment.author.name} style={authorNameStyle} href={`/member/${encodeURIComponent(comment.author.username)}`} aria-label={`Ver perfil de ${comment.author.name}`}>
              <ShopTextContent text={comment.author.name} animation={authorAnimation} />
            </Link></strong>
            <div className={styles.identityMeta}>
              {comment.author.username && <span>@{comment.author.username}</span>}
              <span aria-hidden="true">·</span>
              <time dateTime={comment.createdAt} title={new Date(comment.createdAt).toLocaleString("pt-BR")}>
                {timeAgo(comment.createdAt)}
              </time>
              {comment.edited && <span>· editado</span>}
            </div>
          </div>
          {isOwner && !comment.deleted && (
            <div className={styles.menuWrap}>
              <button className={styles.iconButton} aria-label="Ações do comentário" aria-expanded={menuOpen} onClick={() => setMenuOpen((open) => !open)}>
                <FiMoreHorizontal />
              </button>
              {menuOpen && (
                <div className={styles.menu}>
                  <button onClick={() => { setEditing(true); setMenuOpen(false); }}>Editar</button>
                  <button className={styles.dangerAction} onClick={remove}>Excluir</button>
                </div>
              )}
            </div>
          )}
        </header>

        {comment.deleted ? (
          <p className={styles.removed}>Comentário removido</p>
        ) : editing && currentUser ? (
          <Composer user={currentUser} frame={authorFrame} frameGradient={authorFrameGradient} initialValue={comment.content} submitLabel="Salvar" onCancel={() => setEditing(false)} onSubmit={edit} />
        ) : (
          <p className={styles.commentText}>{renderCommentContent(comment.content, Boolean(comment.parentCommentId))}</p>
        )}

        {!editing && !comment.deleted && (
          <div className={styles.actions}>
            <button className={comment.myReaction === "LIKE" ? styles.reactionActive : ""} onClick={() => void setReaction("LIKE")} disabled={!currentUser || reactionPending} title={currentUser ? "Curtir comentário" : "Entre para curtir"} aria-label="Curtir comentário" aria-pressed={comment.myReaction === "LIKE"}>
              <BiLike aria-hidden="true" />
              <span>{comment.likeCount}</span>
            </button>
            <button className={comment.myReaction === "DISLIKE" ? styles.reactionActive : ""} onClick={() => void setReaction("DISLIKE")} disabled={!currentUser || reactionPending} title={currentUser ? "Não gostei deste comentário" : "Entre para avaliar"} aria-label="Não gostei deste comentário" aria-pressed={comment.myReaction === "DISLIKE"}>
              <BiDislike aria-hidden="true" />
              <span>{comment.dislikeCount}</span>
            </button>
            {currentUser && (
              <button className={styles.replyAction} onClick={() => setReplying((open) => !open)}>
                <BiChat aria-hidden="true" />
                <span>Responder</span>
              </button>
            )}
            {currentUser && currentUser.id !== comment.author.id && (
              <>
                <button onClick={() => openSupport("POINTS")} title="Otaku Points" aria-label="Otaku Points para o comentário">
                  <span className="points-icon" aria-hidden="true">◈</span>
                  <span>Otaku Points</span>
                </button>
              </>
            )}
          </div>
        )}

        {!comment.deleted && (comment.pointsReceived > 0 || comment.digitalAssetTips.length > 0) && (
          <div className={styles.supportSummary} aria-label="Apoios recebidos">
            {comment.pointsReceived > 0 && <span><span className="points-icon" aria-hidden="true">◈</span> {comment.pointsReceived.toLocaleString("pt-BR")} Otaku Points</span>}
            {comment.digitalAssetTips.map((tip) => <span key={tip.asset}><RiTokenSwapLine aria-hidden="true" /> {tip.amount.toLocaleString("pt-BR", { minimumFractionDigits: 4, maximumFractionDigits: 4 })} {tip.asset}</span>)}
          </div>
        )}

        {replying && currentUser && (
          <Composer
            user={currentUser}
            frame={composerFrame}
            frameGradient={composerFrameGradient}
            autoFocus
            animated
            placeholder={`Responder a @${comment.author.username}…`}
            onCancel={() => setReplying(false)}
            onSubmit={(content) => addReply(isReply ? `@${comment.author.username} ${content}` : content)}
          />
        )}

        {comment.replyCount > 0 && (
          <div className={styles.repliesBlock}>
            <button
              className={styles.repliesToggle}
              onClick={() => (repliesOpen ? setRepliesOpen(false) : replies.length ? setRepliesOpen(true) : loadReplies(0))}
              disabled={repliesLoading}
            >
              {repliesLoading && <FiLoader className={styles.spinner} />}
              {repliesOpen ? "Ocultar respostas" : `Ver ${comment.replyCount} ${comment.replyCount === 1 ? "resposta" : "respostas"}`}
            </button>
            {repliesError && (
              <p className={styles.inlineError}>{repliesError} <button onClick={() => loadReplies(0)}>Tentar novamente</button></p>
            )}
            {repliesOpen && (
              <div className={styles.repliesList}>
                {replies.map((reply) => (
                  <CommentItem
                    key={reply.id}
                    comment={reply}
                    chapterId={chapterId}
                    currentUser={currentUser}
                    token={token}
                    isReply
                    equippedFrame={equippedFrame}
                    equippedFont={equippedFont}
                    equippedAnimation={equippedAnimation}
                    equippedFrameGradient={equippedFrameGradient}
                    equippedFontColor={equippedFontColor}
                    pointsBalance={pointsBalance}
                    assetBalances={assetBalances}
                    onDeleted={(result) => {
                      if (result.id === reply.id) {
                        setReplies((current) => current.filter((item) => item.id !== reply.id));
                        setComment((current) => ({ ...current, replyCount: Math.max(0, current.replyCount - 1) }));
                      }
                    }}
                  />
                ))}
                {repliesOffset !== null && (
                  <button className={styles.loadMoreReplies} onClick={() => loadReplies(repliesOffset)} disabled={repliesLoading}>
                    Carregar mais respostas
                  </button>
                )}
              </div>
            )}
          </div>
        )}
      </div>
      {deleteConfirmOpen && (
        <div className={styles.deleteBackdrop}>
          <section className={styles.deleteDialog} role="alertdialog" aria-modal="true" aria-labelledby={`delete-comment-title-${comment.id}`} aria-describedby={`delete-comment-description-${comment.id}`} onKeyDown={(event) => { if (event.key === "Escape" && !deletePending) setDeleteConfirmOpen(false); }}>
            <span className={styles.deleteIcon} aria-hidden="true"><FiTrash2 /></span>
            <h2 id={`delete-comment-title-${comment.id}`}>Excluir comentário?</h2>
            <p id={`delete-comment-description-${comment.id}`}>O comentário será removido. Essa ação não pode ser desfeita.</p>
            <div className={styles.deleteActions}>
              <button type="button" className={styles.deleteCancel} onClick={() => setDeleteConfirmOpen(false)} disabled={deletePending} autoFocus>Cancelar</button>
              <button type="button" className={styles.deleteConfirm} onClick={() => void confirmRemove()} disabled={deletePending}>
                {deletePending ? <><FiLoader className={styles.spinner} aria-hidden="true" /> Excluindo…</> : "Excluir comentário"}
              </button>
            </div>
          </section>
        </div>
      )}
      {supportModal && (
        <div className={styles.supportBackdrop} onMouseDown={(event) => { if (event.target === event.currentTarget && !supportPending) setSupportModal(null); }}>
          <section className={styles.supportDialog} role="dialog" aria-modal="true" aria-labelledby={`support-title-${comment.id}`}>
            <h2 id={`support-title-${comment.id}`}>{supportModal === "POINTS" ? "Enviar Otaku Points" : "Enviar ativo digital"}</h2>
            <p>Esse envio será uma transação irreversível e não poderá ser desfeito.</p>
            {supportModal === "ASSET" && <label>Ativo<select value={supportAsset} onChange={(event) => { setSupportAsset(event.target.value); setSupportAmount(""); }} disabled={supportPending}><option>OTK</option><option>BER</option><option>ZEN</option><option>WLG</option><option>DLC</option><option>JNY</option><option>JWL</option><option>DBD</option><option>PKD</option></select></label>}
            {supportModal === "POINTS" && <div className={styles.pointsBalance}><span>Saldo</span><strong><span className="points-icon" aria-hidden="true">◈</span>{availablePoints.toLocaleString("pt-BR")} Otaku Points</strong></div>}
            {supportModal === "ASSET" && <div className={styles.pointsBalance}><span>Saldo</span><strong>{availableAssetBalance.toLocaleString("pt-BR", { minimumFractionDigits: 4, maximumFractionDigits: 4 })} {supportAsset}</strong></div>}
            <div className={styles.quantityField}><span className={styles.quantityLabel}>{supportModal === "POINTS" ? "Quantidade de Otaku Points" : `Quantidade de ${supportAsset}`}</span><div className={styles.quantityControl}><span className={styles.quantityButtonSlot} onMouseDown={(event) => { event.preventDefault(); clearSupportAmountSelection(); }} onClick={() => !supportPending && adjustSupportAmount(-1)} role="button" tabIndex={supportPending ? -1 : 0} aria-label="Diminuir quantidade" aria-disabled={supportPending} onKeyDown={(event) => { if (!supportPending && (event.key === "Enter" || event.key === " ")) { event.preventDefault(); clearSupportAmountSelection(); adjustSupportAmount(-1); } }}><span className={styles.quantityButton} aria-hidden="true">−</span></span><input type="text" inputMode={supportModal === "POINTS" ? "numeric" : "decimal"} value={supportAmount} max={supportModal === "POINTS" ? availablePoints : availableAssetBalance} onChange={(event) => { if (supportModal === "POINTS") { const digits = event.target.value.replace(/\D/g, ""); setSupportAmount(digits ? String(Math.min(Number(digits), availablePoints)) : ""); } else { const raw = event.target.value.replace(",", "."); if (!/^\d*(?:\.\d{0,4})?$/.test(raw)) return; const numeric = Number(raw); setSupportAmount(Number.isFinite(numeric) && numeric > availableAssetBalance ? availableAssetBalance.toFixed(4).replace(/0+$/, "").replace(/\.$/, "") : event.target.value); } }} disabled={supportPending} placeholder={supportModal === "POINTS" ? "Ex.: 10" : "Ex.: 1,0000"} /><span className={styles.quantityButtonSlot} onMouseDown={(event) => { event.preventDefault(); clearSupportAmountSelection(); }} onClick={() => !supportPending && adjustSupportAmount(1)} role="button" tabIndex={supportPending ? -1 : 0} aria-label="Aumentar quantidade" aria-disabled={supportPending || (supportModal === "POINTS" ? Number(supportAmount) >= availablePoints : Number(supportAmount.replace(",", ".")) >= availableAssetBalance)} onKeyDown={(event) => { if (!supportPending && (event.key === "Enter" || event.key === " ")) { event.preventDefault(); clearSupportAmountSelection(); adjustSupportAmount(1); } }}><span className={styles.quantityButton} aria-hidden="true">+</span></span></div></div>
            <div className={styles.supportActions}><button type="button" onClick={() => setSupportModal(null)} disabled={supportPending}>Cancelar</button><button type="button" className={styles.supportConfirm} onClick={() => void sendSupport()} disabled={supportPending || !supportAmount || Number(supportAmount.replace(",", ".")) <= 0}>{supportPending ? "Enviando…" : "Confirmar envio"}</button></div>
          </section>
        </div>
      )}
    </article>
  );
}

export function Comments({ chapterId }: { chapterId: string }) {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const { authenticatedUser, authLoading, authToken: token } = useUser();
  const currentUser: User | null = authenticatedUser;
  const { inventory } = useShopInventory(authenticatedUser?.id ?? "demo", authenticatedUser?.username);
  const [assetBalances, setAssetBalances] = useState<Record<string, number>>({});
  const frameItem = SHOP_ITEMS.find((item) => item.id === inventory.equipped.frame);
  const fontStyleItem = SHOP_ITEMS.find((item) => item.id === inventory.equipped.fontStyle);
  const fontColorItem = SHOP_ITEMS.find((item) => item.id === inventory.equipped.fontColor);
  const animationItem = SHOP_ITEMS.find((item) => item.id === inventory.equipped.animation);
  const equippedFrame = frameItem?.className;
  const equippedFrameGradient = frameItem?.gradient;
  const equippedFont = fontStyleItem?.className;
  const equippedAnimation = animationItem?.className;
  const equippedFontColor = fontColorItem ? { id: fontColorItem.id, gradient: fontColorItem.gradient, color: fontColorItem.color, glow: fontColorItem.glow } : undefined;
  const [comments, setComments] = useState<Comment[]>([]);
  const [totalCount, setTotalCount] = useState(0);
  const [nextOffset, setNextOffset] = useState<number | null>(null);
  const [sort, setSort] = useState<Sort>("NEWEST");
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState("");
  const requestId = useRef(0);
  const hasLoadedComments = useRef(false);
  const parentCommentId = searchParams.get("parentCommentId");
  const targetReplyId = searchParams.get("replyCommentId");

  useEffect(() => {
    if (!authenticatedUser) {
      setAssetBalances({});
      return;
    }

    let active = true;
    void graphqlRequest<{ myFinanceWallet: { balances: { asset: string; amount: string }[] } }>(
      `query CommentFinanceWallet { myFinanceWallet { balances { asset amount } } }`,
      {},
      token,
    ).then((data) => {
      if (!active) return;
      setAssetBalances(Object.fromEntries(
        data.myFinanceWallet.balances.map((balance) => [
          balance.asset,
          Number(balance.amount.replace(",", ".")) || 0,
        ]),
      ));
    }).catch(() => {
      if (active) setAssetBalances({});
    });

    return () => {
      active = false;
    };
  }, [authenticatedUser, token]);

  const loadComments = useCallback(async (offset = 0, selectedSort = sort) => {
    const currentRequest = ++requestId.current;
    if (offset === 0 && !hasLoadedComments.current) setLoading(true);
    else setLoadingMore(true);
    setError("");
    try {
      const data = await graphqlRequest<{ chapterComments: Connection }>(
        `query ChapterComments($chapterId: ID!, $sort: CommentSort!, $offset: Int!) {
          chapterComments(chapterId: $chapterId, sort: $sort, offset: $offset, limit: 10) {
            items { ${COMMENT_FIELDS} } totalCount nextOffset
          }
        }`,
        { chapterId, sort: selectedSort, offset },
        token,
      );
      if (currentRequest !== requestId.current) return;
      let loadedItems = data.chapterComments.items;
      if (offset === 0 && parentCommentId && !loadedItems.some((item) => item.id === parentCommentId)) {
        try {
          const thread = await graphqlRequest<{ comment: Comment | null }>(
            `query CommentThread($id: ID!) { comment(id: $id) { ${COMMENT_FIELDS} } }`,
            { id: parentCommentId }, token,
          );
          if (thread.comment) loadedItems = [thread.comment, ...loadedItems];
        } catch { /* A conversa continua acessível pela paginação normal. */ }
      }
      if (currentRequest !== requestId.current) return;
      setComments((current) => (offset === 0 ? loadedItems : [...current, ...loadedItems]));
      setTotalCount(data.chapterComments.totalCount);
      setNextOffset(data.chapterComments.nextOffset ?? null);
    } catch (loadError) {
      if (currentRequest === requestId.current) setError(errorMessage(loadError));
    } finally {
      if (currentRequest === requestId.current) {
        hasLoadedComments.current = true;
        setLoading(false);
        setLoadingMore(false);
      }
    }
  }, [chapterId, parentCommentId, sort, token]);

  useEffect(() => { loadComments(0, sort); }, [chapterId, sort, token, loadComments]);

  async function createComment(content: string) {
    const data = await graphqlRequest<{ createComment: Comment }>(
      `mutation CreateComment($chapterId: ID!, $content: String!) {
        createComment(chapterId: $chapterId, content: $content) { ${COMMENT_FIELDS} }
      }`,
      { chapterId, content },
      token,
    );
    setComments((current) =>
      sort === "OLDEST" ? [...current, data.createComment] : [data.createComment, ...current],
    );
    setTotalCount((count) => count + 1);
  }

  return (
    <section className={styles.commentsSection} aria-labelledby="comments-title">
      <div className={styles.sectionHeader}>
        <div className={styles.sectionTitle}>
          <span className={styles.sectionIcon}><GoCommentDiscussion aria-hidden="true" /></span>
          <div>
          <h2 id="comments-title">Comentários</h2>
          <p>{totalCount} {totalCount === 1 ? "comentário" : "comentários"}</p>
          </div>
        </div>
        <label className={styles.sortControl}>
          <span>Ordenar por</span>
          <select value={sort} onChange={(event) => setSort(event.target.value as Sort)}>
            <option value="NEWEST">Mais recentes</option>
            <option value="OLDEST">Mais antigos</option>
            <option value="MOST_LIKED">Mais curtidos</option>
          </select>
        </label>
      </div>

      {authLoading ? (
        <div className={styles.signInPrompt} aria-label="Verificando sessão">
          <span className={`${styles.avatar} ${styles.avatarFallback} ${styles.small}`}>…</span>
          <p>Verificando sua sessão…</p>
        </div>
      ) : currentUser ? (
        <Composer user={currentUser} frame={equippedFrame} frameGradient={equippedFrameGradient} onSubmit={createComment} />
      ) : (
        <div className={styles.signInPrompt}>
          <span className={`${styles.avatar} ${styles.avatarFallback} ${styles.small} ${styles.signInIcon}`} aria-hidden="true"><BiChat /></span>
          <p><Link href={`/signin?next=${encodeURIComponent(pathname)}`}>Acesse sua conta</Link> para participar da conversa.</p>
        </div>
      )}

      {loading ? (
        <div className={styles.skeletonList} aria-label="Carregando comentários">
          {[0, 1, 2].map((item) => <div className={styles.skeleton} key={item}><span /><div><i /><b /></div></div>)}
        </div>
      ) : error ? (
        <div className={styles.errorState} role="alert">
          <p>Não foi possível carregar os comentários.</p>
          <span>{error}</span>
          <button onClick={() => loadComments(0)}>Tentar novamente</button>
        </div>
      ) : comments.length === 0 ? (
        <div className={styles.emptyState}>
          <FiMessageCircle aria-hidden="true" />
          <p>Ainda não há comentários.</p>
          <span>Seja a primeira pessoa a comentar este capítulo.</span>
        </div>
      ) : (
        <div className={styles.commentList}>
          {comments.map((comment) => (
            <CommentItem
              key={comment.id}
              comment={comment}
              chapterId={chapterId}
              currentUser={currentUser}
              token={token}
              equippedFrame={equippedFrame}
              equippedFont={equippedFont}
              equippedAnimation={equippedAnimation}
              equippedFrameGradient={equippedFrameGradient}
              equippedFontColor={equippedFontColor}
              pointsBalance={inventory.balance}
              assetBalances={assetBalances}
              autoOpenReplies={comment.id === parentCommentId}
              targetReplyId={comment.id === parentCommentId ? targetReplyId ?? undefined : undefined}
              onDeleted={() => {
                setComments((current) => current.filter((item) => item.id !== comment.id));
                setTotalCount((count) => Math.max(0, count - 1));
              }}
            />
          ))}
        </div>
      )}

      {!loading && !error && nextOffset !== null && (
        <button className={styles.loadMore} disabled={loadingMore} onClick={() => loadComments(nextOffset)}>
          {loadingMore && <FiLoader className={styles.spinner} />}
          {loadingMore ? "Carregando" : "Carregar mais comentários"}
        </button>
      )}
    </section>
  );
}
