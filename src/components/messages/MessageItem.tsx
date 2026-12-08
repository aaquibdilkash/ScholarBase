"use client";

import React, { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { UserAvatar } from "@/components/ui/UserAvatar";
import { useTimeAgo } from "@/utils/use-time-ago";
import {
  Check,
  CheckCheck,
  Clock,
  AlertCircle,
  Copy,
  MoreVertical,
  Pencil,
  Trash2,
  Loader2,
  Reply,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/Toast";
import { ConfirmationModal } from "@/components/ui/ConfirmationModal";
import { MAX_MESSAGE_BODY } from "@/lib/constants";
import type { SentMessage } from "./MessageInputForm";


interface MessageItemProps {
  message: SentMessage;
  currentUserId?: string;
  otherParticipantLastReadAt: Date;
  onEdit?: (messageId: string, newBody: string) => Promise<boolean>;
  onDelete?: (messageId: string) => Promise<boolean>;
  onRetry?: (message: SentMessage) => void;
  /** Sets this message as the active reply target in the composer. */
  onSetReplyingTo?: (message: SentMessage) => void;
  /**
   * False when the conversation is blocked (either direction) or the viewer's
   * account is frozen. The server rejects edits and deletes in those states,
   * so the menu must not offer them.
   */
  canManage?: boolean;
  /** Shows the sender identity above received messages in group threads. */
  showSenderIdentity?: boolean;
}

// ── Emoji visibility helpers ───────────────────────────────────────────────
// Linux Chrome without Noto Color Emoji falls back to monochrome outlines,
// and 15px yellow glyphs wash out on white / blue bubbles. We wrap every
// emoji in `.sb-emoji` (color-emoji font stack + contrast filter + outline)
// and render emoji-only messages large with a transparent bubble
// (WhatsApp-style) so they stay legible in both themes.
const EMOJI_SEGMENT_RE =
  /(\p{Extended_Pictographic}\uFE0F?|\p{Emoji_Presentation}|\u2764\uFE0F?|[\u{1F1E6}-\u{1F1FF}]{2})/gu;
const EMOJI_STRIP_RE = new RegExp(EMOJI_SEGMENT_RE.source, "gu");
const ZWJ_SKIN_MOD_RE = /[\u200D\uFE0F\u{1F3FB}-\u{1F3FF}\u2190-\u2BFF\u2600-\u27BF]/gu;

function isEmojiOnlyBody(body: string): boolean {
  const text = body.trim().slice(0, 24);
  if (!text) return false;
  // Allow up to 4 emoji graphemes + whitespace only — no letters/numbers.
  const withoutEmoji = text
    .replace(EMOJI_STRIP_RE, "")
    .replace(ZWJ_SKIN_MOD_RE, "")
    .replace(/[\s\u200D]/g, "");
  if (withoutEmoji.length !== 0) return false;
  const graphemes = [...text.replace(/[\s]/g, "")].filter(
    (ch) => ch !== "\u200D" && ch !== "\uFE0F",
  );
  return graphemes.length > 0 && graphemes.length <= 8;
}

function renderBodyWithEmoji(body: string, large: boolean) {
  const parts = body.split(EMOJI_SEGMENT_RE);
  if (parts.length === 1) return body;
  return parts.map((part, i) => {
    EMOJI_STRIP_RE.lastIndex = 0;
    if (part && EMOJI_STRIP_RE.test(part)) {
      return (
        <span
          key={i}
          role="img"
          aria-label="emoji"
          className={`sb-emoji ${large ? "sb-emoji-large" : ""}`}
        >
          {part}
        </span>
      );
    }
    return <React.Fragment key={i}>{part}</React.Fragment>;
  });
}

export const MessageItem = React.memo(
  function MessageItem({
    message,
    currentUserId,
    otherParticipantLastReadAt,
    onEdit,
    onDelete,
    onRetry,
    onSetReplyingTo,
    canManage = true,
    showSenderIdentity = false,
  }: MessageItemProps) {
    const isMine = Boolean(currentUserId && message.senderId === currentUserId);
    const isRead = new Date(message.createdAt) <= otherParticipantLastReadAt;
    const isDeleted = Boolean(message.isDeleted);
    const timeLabel = useTimeAgo(message.createdAt);

    const [menuOpen, setMenuOpen] = useState(false);
    const [menuPosition, setMenuPosition] = useState<{ top: number; left: number } | null>(null);
    const [isEditing, setIsEditing] = useState(false);
    const [editBody, setEditBody] = useState(message.body);
    const [isSaving, setIsSaving] = useState(false);
    const [isDeleteOpen, setIsDeleteOpen] = useState(false);
    const [isDeleting, setIsDeleting] = useState(false);
    // The quoted message is read straight off `message.replyTo` wherever it is
    // rendered, so there is no local alias to keep in sync.
    // WhatsApp-style: emoji-only messages skip the bubble — no background to
    // wash the yellow glyphs out — and render at 2x size instead.
    const emojiOnly = React.useMemo(
      () => !isDeleted && isEmojiOnlyBody(message.body),
      [isDeleted, message.body],
    );
    const editInputRef = useRef<HTMLTextAreaElement | null>(null);
    const actionBarRef = useRef<HTMLDivElement | null>(null);
    const actionButtonRef = useRef<HTMLButtonElement | null>(null);
    const menuRef = useRef<HTMLDivElement | null>(null);
    const { toast } = useToast();

    // ⚡ QUOTE JUMP: Scroll to (and briefly highlight) the quoted message.
    // If it is paginated out of the DOM, tell the user it lives further up.
    const handleQuoteClick = (targetId: string) => {
      // Bubble-aware highlight: a blue flash works on received (light)
      // bubbles but would drown a sent bubble's white text in blue-on-blue,
      // so sent messages flash light instead.
      const highlightBg = isMine ? "bg-white/40" : "bg-blue-500/10";
      const target = document.getElementById(`message-${targetId}`);
      if (target) {
        target.scrollIntoView({ behavior: "smooth", block: "center" });
        target.classList.add(
          "rounded-2xl",
          "ring-2",
          "ring-blue-500",
          "ring-offset-2",
          "ring-offset-white",
          "dark:ring-offset-slate-950",
          highlightBg,
        );
        setTimeout(() => {
          target.classList.remove(
            "rounded-2xl",
            "ring-2",
            "ring-blue-500",
            "ring-offset-2",
            "ring-offset-white",
            "dark:ring-offset-slate-950",
            highlightBg,
          );
        }, 1500);
      } else {
        toast("Quoted message is further up in history.");
      }
    };

    // Close the kebab menu when clicking anywhere outside of it.
    useEffect(() => {
      if (!menuOpen) return;
      const closeOnOutside = (e: MouseEvent) => {
        if (
          !actionBarRef.current?.contains(e.target as Node) &&
          !menuRef.current?.contains(e.target as Node)
        ) {
          setMenuOpen(false);
        }
      };
      document.addEventListener("mousedown", closeOnOutside);
      return () => document.removeEventListener("mousedown", closeOnOutside);
    }, [menuOpen]);

    useEffect(() => {
      if (!menuOpen) {
        setMenuPosition(null);
        return;
      }

      const updateMenuPosition = () => {
        const button = actionButtonRef.current;
        if (!button) return;

        const rect = button.getBoundingClientRect();
        const menuWidth = 144;
        const menuHeight = 76;
        const gap = 4;
        const headerBottom = 72;
        const left = Math.min(
          Math.max(8, rect.right + gap),
          window.innerWidth - menuWidth - 8,
        );
        const menuTopWhenAbove = rect.top - menuHeight - gap;

        if (menuTopWhenAbove < headerBottom) {
          const top = rect.bottom + gap;
          setMenuPosition({ top, left });
          return;
        }

        const top =
          rect.bottom + gap + menuHeight <= window.innerHeight
            ? rect.bottom + gap
            : Math.max(headerBottom, menuTopWhenAbove);

        setMenuPosition({ top, left });
      };

      updateMenuPosition();
      window.addEventListener("resize", updateMenuPosition);
      window.addEventListener("scroll", updateMenuPosition, true);
      return () => {
        window.removeEventListener("resize", updateMenuPosition);
        window.removeEventListener("scroll", updateMenuPosition, true);
      };
    }, [menuOpen]);

    useEffect(() => {
      if (isEditing) {
        editInputRef.current?.focus();
        editInputRef.current?.setSelectionRange(
          editInputRef.current.value.length,
          editInputRef.current.value.length,
        );
      }
    }, [isEditing]);

    const startEdit = () => {
      setMenuOpen(false);
      setEditBody(message.body);
      setIsEditing(true);
    };

    const cancelEdit = () => {
      setIsEditing(false);
      setEditBody(message.body);
    };

    const saveEdit = async () => {
      const trimmed = editBody.trim();
      if (!trimmed || !onEdit || isSaving) return;
      setIsSaving(true);
      const ok = await onEdit(message.id, trimmed);
      setIsSaving(false);
      if (ok) setIsEditing(false);
    };

    const handleEditKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
      if (e.key === "Escape") {
        e.preventDefault();
        cancelEdit();
      } else if (e.key === "Enter" && !e.shiftKey) {
        e.preventDefault();
        saveEdit();
      }
    };

    const requestDelete = () => {
      setMenuOpen(false);
      if (!onDelete) return;
      setIsDeleteOpen(true);
    };

    const copyMessage = async () => {
      setMenuOpen(false);

      try {
        if (navigator.clipboard?.writeText) {
          await navigator.clipboard.writeText(message.body);
        } else {
          const textarea = document.createElement("textarea");
          textarea.value = message.body;
          textarea.setAttribute("readonly", "");
          textarea.style.position = "fixed";
          textarea.style.opacity = "0";
          document.body.appendChild(textarea);
          textarea.select();
          const copied = document.execCommand("copy");
          textarea.remove();
          if (!copied) throw new Error("Copy command was rejected");
        }
        toast("Message copied.");
      } catch {
        toast("Could not copy the message.", "error");
      }
    };

    const handleDelete = async () => {
      if (!onDelete || isDeleting) return;
      setIsDeleting(true);
      await onDelete(message.id);
      setIsDeleting(false);
      setIsDeleteOpen(false);
    };

    // ⚡ TOMBSTONE (Issue 6): Deleted messages render as muted, italicized
    // text with all reactions/actions disabled.
    if (isDeleted) {
      return (
        <div
          id={`message-${message.id}`}
          className={`flex items-center gap-3 rounded-2xl ${isMine ? "flex-row-reverse" : ""}`}
        >
          <Link
            href={`/scholars/${message.sender?.id}`}
            prefetch={false}
            aria-label={`Open ${message.sender?.name || message.sender?.handle || "scholar"}'s profile`}
            className={`block h-8 w-8 shrink-0 overflow-hidden rounded-full bg-slate-300 dark:bg-slate-700 ${isMine ? "hidden" : ""}`}
          >
          <div
            className={`h-8 w-8 shrink-0 overflow-hidden rounded-full bg-slate-300 dark:bg-slate-700 ${isMine ? "hidden" : ""}`}
          >
            {message.sender?.avatarUrl ? (
              <UserAvatar
                src={message.sender.avatarUrl}
                name={message.sender.name}
                imageClassName="rounded-full"
              />
            ) : (
              <div className="flex h-full w-full items-center justify-center rounded-full bg-slate-300 text-xs font-semibold text-slate-600 dark:bg-slate-700 dark:text-slate-200">
                {message.sender?.name?.charAt(0).toUpperCase() || "@"}
              </div>
            )}
          </div>
          </Link>
          <div className="max-w-[75%] rounded-lg border border-dashed border-slate-300 bg-slate-100 px-4 py-2 dark:border-slate-500 dark:bg-slate-800/70">
            <p className="text-sm italic text-slate-500 dark:text-slate-300">
              This message was deleted
            </p>
            <div className="mt-1 flex items-center justify-end gap-1.5">
              <p
                suppressHydrationWarning
                className="text-[10px] text-slate-400 dark:text-slate-500"
              >
                {timeLabel}
              </p>
            </div>
          </div>
        </div>
      );
    }

    return (
      <div
        id={`message-${message.id}`}
        className={`group flex min-w-0 w-full items-center gap-3 rounded-2xl ${isMine ? "flex-row-reverse" : ""}`}
      >
        <Link
          href={`/scholars/${message.sender.id}`}
          prefetch={false}
          aria-label={`Open ${message.sender.name || message.sender.handle || "scholar"}'s profile`}
          className={`block h-8 w-8 shrink-0 overflow-hidden rounded-full bg-slate-300 dark:bg-slate-700 ${isMine ? "hidden" : ""}`}
        >
        <div
          className={`h-8 w-8 shrink-0 overflow-hidden rounded-full bg-slate-300 dark:bg-slate-700 ${isMine ? "hidden" : ""}`}
        >
          {message.sender.avatarUrl ? (
            <UserAvatar
              src={message.sender.avatarUrl}
              name={message.sender.name}
              imageClassName="rounded-full"
            />
          ) : (
            <div className="flex h-full w-full items-center justify-center rounded-full bg-slate-300 text-xs font-semibold text-slate-600 dark:bg-slate-700 dark:text-slate-200">
              {message.sender.name?.charAt(0).toUpperCase() || "@"}
            </div>
          )}
          </div>
          </Link>
        <div className="flex min-w-0 max-w-[90%] flex-col items-start">
          {showSenderIdentity && !isMine && (
            <div className="mb-1 flex min-w-0 items-baseline gap-2 px-1">
              <Link
                href={`/scholars/${message.sender.id}`}
                prefetch={false}
                title={
                  message.sender.handle ? `@${message.sender.handle}` : undefined
                }
                className="min-w-0 truncate text-xs font-semibold text-slate-700 hover:text-blue-600 hover:underline dark:text-slate-200 dark:hover:text-blue-300"
              >
                {message.sender.name ||
                  (message.sender.handle
                    ? `@${message.sender.handle}`
                    : "Scholar")}
              </Link>
            </div>
          )}
          <div className="flex min-w-0 max-w-full items-center gap-0">

          {/* ⚡ ISSUE 6: Message action bar (kebab) on owned, delivered messages.
              DB-loaded messages have no `status` field — only optimistic
              realtime ones are marked "sent" — so treat undefined as sent. */}
          {(!isMine || message.status === "sent" || !message.status) && !isEditing && (
            <div
              ref={actionBarRef}
              className="relative order-3 flex h-7 w-7 shrink-0 self-center items-center justify-center opacity-100 transition-opacity"
            >
              <button
                type="button"
                ref={actionButtonRef}
                onClick={() => setMenuOpen((o) => !o)}
                aria-label="Message actions"
                aria-haspopup="menu"
                aria-expanded={menuOpen}
                className="inline-flex h-7 w-7 items-center justify-center rounded-full text-slate-500 hover:bg-slate-200 hover:text-slate-700 focus-visible:opacity-100 dark:text-slate-400 dark:hover:bg-slate-700 dark:hover:text-slate-200"
              >
                <MoreVertical className="h-4 w-4" />
              </button>
            </div>
          )}

          {menuOpen && menuPosition && typeof document !== "undefined" &&
            createPortal(
              <div
                ref={menuRef}
                role="menu"
                style={{ top: menuPosition.top, left: menuPosition.left }}
                className="fixed z-menu w-36 rounded-xl border border-slate-200 bg-white p-1 shadow-lg dark:border-slate-700 dark:bg-slate-900"
              >
                {isMine && canManage && (
                  <button
                    type="button"
                    onClick={startEdit}
                    className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs font-medium text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800"
                  >
                    <Pencil className="h-3.5 w-3.5" />
                    Edit
                  </button>
                )}
                <button
                  type="button"
                  onClick={copyMessage}
                  className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs font-medium text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800"
                >
                  <Copy className="h-3.5 w-3.5" />
                  Copy
                </button>
                {isMine && canManage && (
                  <button
                    type="button"
                    onClick={requestDelete}
                    className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs font-medium text-red-600 hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-500/10"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Delete
                  </button>
                )}
              </div>,
              document.body,
            )}

          {/* ⚡ ISSUE 4: Retry affordance for failed sends */}
          {isMine && message.status === "failed" && message.retryable !== false && onRetry && (
            <button
              type="button"
              onClick={() => onRetry(message)}
              className="self-center rounded-full border border-red-200 px-2.5 py-1 text-[11px] font-semibold text-red-600 hover:bg-red-50 dark:border-red-500/30 dark:text-red-400 dark:hover:bg-red-500/10"
            >
              Retry
            </button>
          )}

          {isEditing && isMine ? (
            // ⚡ Native themed inline edit form (replaces the bubble entirely)
            <div className="w-72 rounded-2xl border border-slate-200 bg-white p-3 shadow-lg sm:w-96 dark:border-slate-700 dark:bg-slate-900">
              <label
                htmlFor={`edit-message-${message.id}`}
                className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-300"
              >
                Edit message
              </label>
              <textarea
                ref={editInputRef}
                id={`edit-message-${message.id}`}
                value={editBody}
                onChange={(e) => setEditBody(e.target.value)}
                onKeyDown={handleEditKeyDown}
                rows={Math.min(5, editBody.split("\n").length + 1)}
                maxLength={MAX_MESSAGE_BODY}
                disabled={isSaving}
                aria-label="Edit message"
                className="sb-input w-full resize-none rounded-xl px-3 py-2 text-sm"
              />
              <div className="mt-2.5 flex items-center justify-between gap-2">
                <span className="text-[11px] text-slate-400 dark:text-slate-500">
                  {editBody.length}/{MAX_MESSAGE_BODY}
                  <span className="ml-2 hidden sm:inline">
                    Enter to save · Esc to cancel
                  </span>
                </span>
                <div className="flex items-center gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={cancelEdit}
                    disabled={isSaving}
                  >
                    Cancel
                  </Button>
                  <Button
                    onClick={saveEdit}
                    disabled={isSaving || !editBody.trim()}
                  >
                    {isSaving ? (
                      <span className="inline-flex items-center gap-2">
                        <Loader2 className="h-4 w-4 animate-spin" />
                        Saving...
                      </span>
                    ) : (
                      "Save"
                    )}
                  </Button>
                </div>
              </div>
            </div>
          ) : (
            <div
              className={
                emojiOnly
                  ? `min-w-0 max-w-full overflow-hidden scroll-mt-32 bg-transparent px-1 py-1 [overflow-wrap:anywhere] ${message.status === "sending" ? "opacity-70" : ""}`
                  : `min-w-0 max-w-full overflow-hidden rounded-lg [overflow-wrap:anywhere] ${
                      message.replyTo ? "px-2 py-2" : "px-4 py-2"
                    } ${
                      isMine
                        ? "bg-blue-500 text-white"
                        : "bg-slate-100 text-slate-900 dark:bg-slate-800 dark:text-slate-200"
                    } ${message.status === "sending" ? "opacity-70" : ""}`
              }
            >
              <>
                {message.replyTo && (
                  <button
                    type="button"
                    onClick={() => handleQuoteClick(message.replyTo!.id)}
                    className="mb-1.5 block w-full rounded-md border-l-2 border-blue-500 bg-white px-1.5 py-1.5 text-left transition hover:bg-blue-50 dark:border-blue-300 dark:bg-slate-500 dark:hover:bg-slate-600"
                    aria-label="Jump to quoted message"
                  >
                    <span className="block text-[11px] font-bold text-blue-700 dark:text-blue-200">
                      {message.replyTo.sender.name ||
                        (message.replyTo.sender.handle
                          ? `@${message.replyTo.sender.handle}`
                          : "Scholar")}
                    </span>
                    {message.replyTo.isDeleted ? (
                      <span className="block text-[11px] italic text-slate-500 dark:text-slate-300">
                        Original message was deleted
                      </span>
                    ) : (
                      <span className="block line-clamp-1 min-w-0 max-w-full text-[11px] [overflow-wrap:anywhere] text-slate-700 dark:text-white">
                        {renderBodyWithEmoji(message.replyTo.body, false)}
                      </span>
                    )}
                  </button>
                )}
                <p className={emojiOnly ? "text-4xl leading-snug whitespace-pre-wrap [overflow-wrap:anywhere] min-w-0 max-w-full" : "text-sm whitespace-pre-wrap [overflow-wrap:anywhere] min-w-0 max-w-full"}>
                  {renderBodyWithEmoji(message.body, emojiOnly)}
                </p>
                <div className="mt-1 flex items-center justify-end gap-1.5">
                  {message.editedAt && (
                    <span
                      className={`text-[10px] italic ${isMine ? "text-blue-100" : "text-slate-400 dark:text-slate-500"}`}
                    >
                      (edited)
                    </span>
                  )}
                  <p
                    suppressHydrationWarning
                    className={`text-[10px] ${
                      isMine
                        ? "text-blue-100"
                        : "text-slate-400 dark:text-slate-500"
                    }`}
                  >
                    {timeLabel}
                  </p>
                  {isMine && (
                    <div className="flex items-center text-blue-100">
                      {message.status === "sending" ? (
                        <Clock className="h-[14px] w-[14px] opacity-70" />
                      ) : message.status === "failed" ? (
                        <AlertCircle className="h-[14px] w-[14px] text-red-600 dark:text-red-400" />
                      ) : isRead ? (
                        <CheckCheck className="h-[14px] w-[14px] text-blue-200" />
                      ) : (
                        <Check className="h-[14px] w-[14px] opacity-70" />
                      )}
                    </div>
                  )}
                </div>
              </>
            </div>
          )}

          {/* ⚡ QUOTE REPLY: Always-visible reply trigger (mobile friendly).
              Placed last so `flex-row-reverse` paints it on the LEFT edge of
              own messages, and to the right of received messages. */}
          {!isEditing && (
            <button
              type="button"
              onClick={() => onSetReplyingTo?.(message)}
              aria-label="Reply to message"
              title="Reply"
              className="flex h-7 w-7 shrink-0 self-center items-center justify-center rounded-full p-1.5 text-slate-500 transition hover:bg-blue-50 hover:text-blue-600 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-blue-400"
            >
              <Reply className="h-4 w-4" />
            </button>
          )}
          </div>
        </div>

        {/* ⚡ Shared app-wide confirmation modal for delete */}
        <ConfirmationModal
          isOpen={isDeleteOpen}
          onClose={() => setIsDeleteOpen(false)}
          onConfirm={handleDelete}
          title="Delete message?"
          message="This message will be deleted for everyone in this conversation. This cannot be undone."
          isConfirming={isDeleting}
          confirmLabel="Delete"
          confirmingLabel="Deleting..."
        />
      </div>
    );
  },
  // Custom comparator: re-render only when relevant fields change
  (prevProps, nextProps) => {
    return (
      prevProps.message.id === nextProps.message.id &&
      prevProps.message.status === nextProps.message.status &&
      prevProps.message.body === nextProps.message.body &&
      prevProps.message.editedAt === nextProps.message.editedAt &&
      prevProps.message.isDeleted === nextProps.message.isDeleted &&
      prevProps.message.replyToId === nextProps.message.replyToId &&
      prevProps.message.replyTo?.id === nextProps.message.replyTo?.id &&
      prevProps.message.replyTo?.isDeleted ===
        nextProps.message.replyTo?.isDeleted &&
      prevProps.message.replyTo?.body === nextProps.message.replyTo?.body &&
      prevProps.onSetReplyingTo === nextProps.onSetReplyingTo &&
      prevProps.showSenderIdentity === nextProps.showSenderIdentity &&
      prevProps.otherParticipantLastReadAt.getTime() ===
        nextProps.otherParticipantLastReadAt.getTime() &&
      prevProps.onEdit === nextProps.onEdit &&
      prevProps.onDelete === nextProps.onDelete &&
      prevProps.onRetry === nextProps.onRetry &&
      prevProps.canManage === nextProps.canManage
    );
  },
);
