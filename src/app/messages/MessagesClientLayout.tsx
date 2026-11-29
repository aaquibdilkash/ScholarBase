"use client";

import { useState, useEffect, useCallback, Suspense, useContext, useRef, type Dispatch, type SetStateAction } from "react";
import Link from "next/link";
import { UserAvatar } from "@/components/ui/UserAvatar";
import { usePathname } from "next/navigation";
import { supabase } from "@/utils/supabase/client";
import { useTimeAgo } from "@/utils/use-time-ago";
import type { User, AuthChangeEvent, Session } from "@supabase/supabase-js";
import { getInbox, getConversationPreview } from "@/app/actions/messages";
import { usePresence } from "@/components/interactions/PresenceProvider";
import { MessagesActionsDropdown } from "@/components/messages/MessagesActionsDropdown";
import { PendingGroupInvitesCard } from "@/components/messages/PendingGroupInvitesCard";
import { MessagesLayoutContext } from "./messages-context";
import { Check, CheckCheck, ChevronsLeft, ChevronsRight, Loader2 } from "lucide-react";
import useMediaQuery from "@/hooks/useMediaQuery";
import { useInboxSearch } from "@/hooks/useInboxSearch";
import { SearchInput } from "@/components/ui/SearchInput";
import { Skeleton } from "@/components/ui/Skeleton";

type Participant = { user: { id: string; name: string | null; handle: string | null; avatarUrl: string | null; isFrozen?: boolean; isDeleted?: boolean; }; lastReadAt: Date | string | null; leftAt?: Date | string | null; };
type Message = { id?: string; body: string; createdAt?: Date | string | number; senderId?: string; sender?: { id: string; }; };
type InboxConversation = { id: string; type: "DIRECT" | "GROUP"; title: string | null; lastMessageAt: Date | string; participants: Participant[]; messages: Message[]; unreadCount: number };

// ⚡ INFINITE SCROLL: conversations per page.
const PAGE_SIZE = 10;

// Presence state typing now lives in PresenceProvider (global channel).

/** ⚡ Shared-ticker relative timestamp for sidebar previews (Issue 2). */
function SidebarTimeAgo({ date }: { date: Date | string | number | null | undefined }) {
  const label = useTimeAgo(date);
  return <>{label}</>;
}

function ConversationSidebarSkeleton({ expanded }: { expanded: boolean }) {
  return (
    <div
      className="space-y-2 p-2"
      role="status"
      aria-label="Loading conversations"
    >
      {Array.from({ length: 4 }).map((_, index) => (
        <div
          key={index}
          className={`flex items-center gap-3 rounded-xl p-3 ${expanded ? "" : "justify-center"}`}
        >
          <Skeleton className="h-10 w-10 shrink-0 rounded-full" />
          {expanded && (
            <div className="min-w-0 flex-1 space-y-2">
              <Skeleton className="h-4 w-3/5" />
              <Skeleton className="h-3 w-4/5" />
            </div>
          )}
        </div>
      ))}
    </div>
  );
}

function ConversationSidebar({ user, isAuthLoading, isInline = false }: { user: User | null; isAuthLoading: boolean; isInline?: boolean }) {
  const [inbox, setInbox] = useState<InboxConversation[]>([]);
  const { onlineUserIds } = usePresence();
  const [, setTick] = useState(0);

  const inboxRef = useRef<InboxConversation[]>([]);
  const inboxRefreshInFlightRef = useRef<Set<string>>(new Set());
  const [isLoading, setIsLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");
  // ⚡ PAGINATION + SERVER-SIDE SEARCH state.
  const [hasMore, setHasMore] = useState(false);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  // Debounced, race-safe: null while no search is applied, results once it
  // settles. Late responses for a cleared/changed term are dropped.
  const { results: searchResults, isSearching, searchNow } = useInboxSearch(
    user?.id,
    searchQuery,
  );
  const sentinelRef = useRef<HTMLDivElement | null>(null);
  const pathname = usePathname();
  const pathnameRef = useRef(pathname);
  const { isSidebarOpen, setIsSidebarOpen, mobileOpen } = useContext(MessagesLayoutContext)!;
  const isDesktop = useMediaQuery("(min-width: 1024px)");

  // ⚡ Only the INLINE copy (mobile /messages) hides the collapse toggle — it
  // has no drawer to collapse. The desktop drawer on /messages keeps it, since
  // the cookie-driven collapsed rail still applies there.
  const isInlineList = isInline;
  const isConversationView = pathname.startsWith("/messages/") && pathname !== "/messages/new";

  // ⚡ ZERO CLS: this is derived from state only — never from a JS-measured
  // breakpoint — so SSR and the first client paint always agree. On desktop it
  // tracks the cookie-backed state; on mobile it flips when the drawer opens.
  const showExpanded = isInlineList
    ? (isDesktop ? isSidebarOpen : true)
    : isSidebarOpen || mobileOpen;

  useEffect(() => {
    pathnameRef.current = pathname;
  }, [pathname]);

  useEffect(() => {
    inboxRef.current = inbox;
  }, [inbox]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const interval = setInterval(() => {
      setTick((t) => t + 1);
    }, 30000);
    return () => clearInterval(interval);
  }, []);

  // ⚡ PRESENCE: Online status now comes from the single global
  // `presence:global` channel (PresenceProvider) — no per-component channels.

  useEffect(() => {
    if (user) {
      setIsLoading(true);
      getInbox(user.id, PAGE_SIZE)
        .then((data) => {
          setInbox(data.map((conversation) => ({ ...conversation, type: conversation.type ?? "DIRECT", title: conversation.title ?? null })));
          setHasMore(data.length === PAGE_SIZE);
        })
        .catch(() => setInbox([]))
        .finally(() => setIsLoading(false));
    } else {
      setInbox([]);
      setHasMore(false);
      setIsLoading(false);
    }
  }, [user]);

  function normalizeTimestamp(value: Date | string | number | null | undefined): Date | string | number {
    if (!value && value !== 0) return new Date();
    if (typeof value === 'number') return value;
    if (typeof value === 'string') {
      const trimmed = value.trim();
      // ⚡ Postgres timestamps can arrive naive (no timezone). Treat them as
      // UTC so relative times are never skewed by the client's locale.
      if (!/[Zz]$|[+-]\d{2}:?\d{2}$/.test(trimmed)) {
        return trimmed.replace(' ', 'T') + 'Z';
      }
    }
    return value;
  }

  useEffect(() => {
    if (!user) return;

    // ⚡ The `postgres_changes` listener on `ConversationParticipant` that used to
    // sit here was unfiltered — every participant-row write in the database was
    // authorized against, and pushed to, every open inbox — and it was redundant:
    // `conversation-read` already zeroes the count when a conversation is opened
    // and `message-sent` already zeroes it after the user sends.
    // The active conversation already receives the confirmed message over
    // Broadcast. Reuse that event for the sidebar instead of fetching the
    // inbox again.
    const handleMessageReceived = (event: CustomEvent) => {
      const { conversationId, message } = event.detail ?? {};
      if (!conversationId || !message || message.senderId === user.id) return;

      if (!inboxRef.current.some((item) => item.id === conversationId)) {
        // The conversation may be outside the current paginated page. Load
        // one inbox page only once per conversation so its row can appear
        // with the server-computed unread count.
        if (!inboxRefreshInFlightRef.current.has(conversationId)) {
          inboxRefreshInFlightRef.current.add(conversationId);
          getInbox(user.id, PAGE_SIZE)
            .then((data) => {
              const fresh = data.find((item) => item.id === conversationId);
              if (fresh) {
                setInbox((current) => [
                  fresh,
                  ...current.filter((item) => item.id !== conversationId),
                ]);
              }
            })
            .finally(() => {
              inboxRefreshInFlightRef.current.delete(conversationId);
            });
        }
        return;
      }

      setInbox((currentInbox) => {
        const convIndex = currentInbox.findIndex((c) => c.id === conversationId);
        if (convIndex === -1) return currentInbox;

        const updatedInbox = [...currentInbox];
        const targetConv = { ...updatedInbox[convIndex] };
        const isDuplicate = targetConv.messages[0]?.id === message.id;
        targetConv.messages = [{
          id: message.id,
          body: message.body,
          senderId: message.senderId,
          createdAt: normalizeTimestamp(message.createdAt),
        }];
        targetConv.lastMessageAt = normalizeTimestamp(message.createdAt) as string | Date;
        const routeSegments = pathnameRef.current.split("/").filter(Boolean);
        const activeConversationId =
          routeSegments[0] === "messages" ? routeSegments[1] : undefined;
        const isActiveConversation =
          activeConversationId === decodeURIComponent(String(conversationId));
        if (!isDuplicate && !isActiveConversation) {
          targetConv.unreadCount = (targetConv.unreadCount || 0) + 1;
        }
        updatedInbox.splice(convIndex, 1);
        updatedInbox.unshift(targetConv);
        return updatedInbox;
      });
    };

    const handleConversationRead = (event: CustomEvent) => {
      const { conversationId, userId: eventUserId } = event.detail;
      if (eventUserId !== user.id) return;
      
      setInbox((currentInbox) => {
        return currentInbox.map((conv) => {
          if (conv.id !== conversationId) return conv;
          return {
            ...conv,
            unreadCount: 0,
            participants: conv.participants.map((p) =>
              p.user.id === user.id ? { ...p, lastReadAt: new Date() } : p,
            ),
          };
        });
      });
    };

    // ⚡ ISSUE 1 & 2: Optimistic sidebar sync when the active chat window sends
    // a message — update preview, lastMessageAt, own read state and re-sort
    // immediately, without waiting for the server or realtime events.
    const handleMessageSent = (event: CustomEvent) => {
      const { conversationId, message } = event.detail;
      
      setInbox((currentInbox) => {
        const convIndex = currentInbox.findIndex((c) => c.id === conversationId);
        if (convIndex === -1) return currentInbox;

        const updatedInbox = [...currentInbox];
        const targetConv = { ...updatedInbox[convIndex] };
        targetConv.messages = [{
          body: message.body,
          senderId: message.senderId,
          createdAt: message.createdAt,
        }];
        targetConv.lastMessageAt = message.createdAt;
        // ⚡ The sender has by definition read everything up to now.
        targetConv.unreadCount = 0;
        targetConv.participants = targetConv.participants.map((p) =>
          p.user.id === message.senderId
            ? { ...p, lastReadAt: message.createdAt }
            : p,
        );
        
        updatedInbox.splice(convIndex, 1);
        updatedInbox.unshift(targetConv);
        return updatedInbox;
      });
    };

    // ⚡ NEW-CONVERSATION SYNC (Rule 1): `NewMessageForm` dispatches
    // `conversation-created` with the new id *before* `router.push` navigates.
    // New thread = optimistic prepend from the event payload (zero queries),
    // reconciled with one PK `getConversationPreview` (deduped via the
    // in-flight ref), never a page refetch. Existing thread (e.g. double-
    // submit resolved server-side to the old id) = single-row fetch + merge
    // to top. `unreadCount` stays 0 — the creator just marked themselves read
    // inside the same transaction.
    const handleConversationCreated = (event: CustomEvent) => {
      const detail = event.detail as
        | {
            conversationId?: string;
            messageId?: string;
            body?: string;
            recipient?: {
              id: string;
              name: string | null;
              handle: string | null;
              avatarUrl: string | null;
            } | null;
          }
        | undefined;
      const conversationId = detail?.conversationId;
      if (!conversationId) return;

      setSearchQuery("");

      if (inboxRef.current.some((c) => c.id === conversationId)) {
        setInbox((prev) => {
          const idx = prev.findIndex((c) => c.id === conversationId);
          if (idx <= 0) return prev;
          const next = [...prev];
          const [existing] = next.splice(idx, 1);
          return [existing, ...next];
        });
        return;
      }

      const mergePreview = () => {
        if (inboxRefreshInFlightRef.current.has(conversationId)) return;
        inboxRefreshInFlightRef.current.add(conversationId);
        getConversationPreview(conversationId)
          .then((preview) => {
            if (!preview) {
              // Rejected post-creation (e.g. block raced the insert): drop the
              // optimistic row rather than leaving a phantom conversation.
              setInbox((prev) => prev.filter((c) => c.id !== conversationId));
              return;
            }
            setInbox((prev) =>
              prev.some((c) => c.id === preview.id)
                ? prev.map((c) =>
                    c.id === preview.id ? (preview as InboxConversation) : c,
                  )
                : [preview as InboxConversation, ...prev],
            );
          })
          .catch(() => {})
          .finally(() => {
            inboxRefreshInFlightRef.current.delete(conversationId);
          });
      };

      // No recipient payload (existing thread): fetch the single row directly.
      if (!detail?.recipient) {
        mergePreview();
        return;
      }

      const now = new Date();
      const optimistic: InboxConversation = {
        id: conversationId,
        type: "DIRECT",
        title: null,
        lastMessageAt: now,
        unreadCount: 0,
        participants: [
          {
            user: {
              id: detail.recipient.id,
              name: detail.recipient.name,
              handle: detail.recipient.handle,
              avatarUrl: detail.recipient.avatarUrl,
            },
            lastReadAt: now,
          },
        ],
        messages: [
          {
            id: detail.messageId,
            body: detail.body ?? "",
            createdAt: now,
            senderId: user.id,
          },
        ],
      };
      setInbox((prev) =>
        prev.some((c) => c.id === conversationId) ? prev : [optimistic, ...prev],
      );
      mergePreview();
    };

    const handleConversationUpdated = (event: CustomEvent) => {
      const conversationId = event.detail?.conversationId;
      if (!conversationId) return;
      if (inboxRefreshInFlightRef.current.has(conversationId)) return;
      inboxRefreshInFlightRef.current.add(conversationId);
      getConversationPreview(conversationId)
        .then((preview) => {
          if (!preview) return;
          setInbox((prev) =>
            prev.some((c) => c.id === preview.id)
              ? prev.map((c) => (c.id === preview.id ? (preview as InboxConversation) : c))
              : prev,
          );
        })
        .catch(() => {})
        .finally(() => {
          inboxRefreshInFlightRef.current.delete(conversationId);
        });
    };

    window.addEventListener('conversation-read', handleConversationRead as EventListener);
    window.addEventListener('message-sent', handleMessageSent as EventListener);
    window.addEventListener('message-received', handleMessageReceived as EventListener);
    window.addEventListener('conversation-created', handleConversationCreated as EventListener);
    window.addEventListener('conversation-updated', handleConversationUpdated as EventListener);
    return () => {
      window.removeEventListener('conversation-read', handleConversationRead as EventListener);
      window.removeEventListener('message-sent', handleMessageSent as EventListener);
      window.removeEventListener('message-received', handleMessageReceived as EventListener);
      window.removeEventListener('conversation-created', handleConversationCreated as EventListener);
      window.removeEventListener('conversation-updated', handleConversationUpdated as EventListener);
    };
  }, [user]);

  // ⚡ INFINITE SCROLL: fetch the next page using the last loaded conversation
  // as the cursor. Skipped entirely while a search is active.
  const loadMore = useCallback(() => {
    if (!user || isLoadingMore || !hasMore || searchQuery.trim()) return;
    const cursor = inboxRef.current[inboxRef.current.length - 1]?.id;
    if (!cursor) return;
    setIsLoadingMore(true);
    getInbox(user.id, PAGE_SIZE, cursor)
      .then((data) => {
        setInbox((prev) => {
          const seen = new Set(prev.map((c) => c.id));
          const fresh = data.filter((c) => !seen.has(c.id));
          return [...prev, ...fresh];
        });
        setHasMore(data.length === PAGE_SIZE);
      })
      .catch(() => setHasMore(false))
      .finally(() => setIsLoadingMore(false));
  }, [user, isLoadingMore, hasMore, searchQuery]);

  useEffect(() => {
    const node = sentinelRef.current;
    if (!node || searchResults !== null) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0].isIntersecting) loadMore();
      },
      { rootMargin: "120px" },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [loadMore, searchResults]);

  // ⚡ SEARCH lives in `useInboxSearch`: debounced, floored at the shared
  // MIN_SEARCH_LENGTH, and race-safe so clearing the box always restores the
  // paginated inbox instead of a late empty result set.

  // ⚡ Keep the laptop sidebar open on conversation selection. Only the mobile
  // drawer should collapse after a click; desktop uses the persisted rail state.
  const closeSidebarIfMobile = () => {
    if (!isDesktop) {
      setIsSidebarOpen(false);
    }
  };
  const handleNewMessageClick = () => closeSidebarIfMobile();

  // ⚡ When searching, show the server results (from the whole database);
  // otherwise show the paginated inbox. No client-side filtering.
  const displayList = searchResults ?? inbox;

  return (
    <div className="flex h-full flex-col overflow-y-auto">
      <div className={`flex h-16 shrink-0 items-center border-b border-slate-200 px-2.5 dark:border-slate-800 sm:px-4 ${showExpanded ? "justify-between gap-2" : "justify-center"}`}>
        {showExpanded && <h2 className="min-w-0 truncate text-base font-semibold text-slate-900 dark:text-slate-100 sm:text-lg xl:text-xl">Conversations</h2>}
        <div className="flex shrink-0 items-center gap-1 sm:gap-2">
          {(!isInlineList || showExpanded) && (
            <MessagesActionsDropdown onNavigate={handleNewMessageClick} />
          )}
          {/* No drawer to collapse on the inline /messages list. */}
          {(!isInlineList || isDesktop) && (!isConversationView || !isDesktop) && (
            <button onClick={() => setIsSidebarOpen((prev) => !prev)} className={`inline-flex h-8 w-8 items-center justify-center rounded-full text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800 ${isInlineList ? "lg:inline-flex" : ""}`} aria-label={showExpanded ? "Collapse conversations" : "Expand conversations"}>
              {showExpanded ? <ChevronsLeft className="h-5 w-5" /> : <ChevronsRight className="h-5 w-5" />}
            </button>
          )}
        </div>
      </div>

      {showExpanded && (
        <div className="px-4 pb-2 pt-2 border-b border-slate-100 dark:border-slate-900">
          <form
            role="search"
            onSubmit={(event) => {
              event.preventDefault();
              searchNow();
            }}
          >
            <SearchInput
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              onClear={() => setSearchQuery("")}
              loading={isSearching}
              placeholder="Search by name or handle…"
              aria-label="Search conversations"
            />
          </form>
        </div>
      )}

      {showExpanded && <PendingGroupInvitesCard />}

      <div className="flex-1 overflow-y-auto overflow-x-hidden">
        {user ? (
          isLoading ? (
            <ConversationSidebarSkeleton expanded={showExpanded} />
          ) : displayList.length > 0 ? (
            <div className="space-y-2 p-2 overflow-x-hidden">
              {displayList.map((conversation) => {
                const isGroup = conversation.type === "GROUP";
                const otherParticipantData = conversation.participants.find((p) => p.user.id !== user.id) ?? conversation.participants[0];
                const otherParticipant = otherParticipantData?.user ?? conversation.participants[0]?.user;
                const latestMessage = conversation.messages[0];
                const participantData = conversation.participants.find((p) => p.user.id === user.id);
                const lastReadAt = participantData?.lastReadAt ? new Date(participantData.lastReadAt) : new Date(0);
                const latestSenderId = latestMessage
                  ? (latestMessage.senderId || latestMessage.sender?.id)
                  : undefined;
                const latestMessageIsMine = latestSenderId === user.id;
                const latestMessageCreatedAt = latestMessage
                  ? new Date(latestMessage.createdAt ?? 0)
                  : null;
                const otherParticipantLastReadAt = otherParticipantData?.lastReadAt
                  ? new Date(otherParticipantData.lastReadAt)
                  : new Date(0);
                const isLastMessageReadByOther = Boolean(
                  latestMessageIsMine &&
                  latestMessageCreatedAt &&
                  latestMessageCreatedAt <= otherParticipantLastReadAt,
                );
                const isOtherUserOnline = !isGroup && !otherParticipant?.isFrozen && onlineUserIds.has(otherParticipant?.id || "");
                const viewerLeft = Boolean(participantData?.leftAt);
                const isUnread =
                  !viewerLeft &&
                  (conversation.unreadCount > 0 ||
                    (latestSenderId !== undefined &&
                      latestSenderId !== user.id &&
                      new Date(conversation.lastMessageAt) > lastReadAt));
                const isActive = pathname === `/messages/${conversation.id}`;

                return (
                  <Link prefetch={false}
                    key={conversation.id}
                    href={`/messages/${conversation.id}`}
                    onClick={() => {
                      setInbox((current) =>
                        current.map((item) =>
                          item.id === conversation.id
                            ? { ...item, unreadCount: 0 }
                            : item,
                        ),
                      );
                      closeSidebarIfMobile();
                    }}
                    className={`block rounded-lg transition ${showExpanded ? "p-3" : "p-2 flex justify-center"} ${isActive ? "bg-slate-100 dark:bg-slate-800" : isUnread ? "bg-blue-50 dark:bg-blue-950/40" : "hover:bg-slate-100 dark:hover:bg-slate-800/70"}`}
                  >
                    <div className={`flex min-w-0 items-center overflow-hidden ${showExpanded ? "justify-between gap-2" : "justify-center"}`}>
                      <div className={`flex min-w-0 items-center ${showExpanded ? "flex-1 gap-3" : ""}`}>
                        <div className="relative h-10 w-10 shrink-0">
                          {isGroup ? (
                            <div className="flex h-full w-full items-center justify-center rounded-full bg-blue-100 text-sm font-bold text-blue-700 dark:bg-blue-950 dark:text-blue-200">G</div>
                          ) : otherParticipant?.avatarUrl ? (
                            <UserAvatar
                              src={otherParticipant.avatarUrl}
                              name={otherParticipant?.name}
                              imageClassName="rounded-full"
                              fallbackClassName="rounded-full bg-slate-300 text-sm font-semibold text-slate-600 dark:bg-slate-700 dark:text-slate-200"
                            />
                          ) : (
                            <div className="flex h-full w-full items-center justify-center rounded-full bg-slate-300 text-sm font-semibold text-slate-600 dark:bg-slate-700 dark:text-slate-200">
                              {otherParticipant?.name?.charAt(0).toUpperCase() || otherParticipant?.handle?.charAt(0).toUpperCase() || "@"}
                            </div>
                          )}
                          {isOtherUserOnline && otherParticipant?.id && <div className="absolute bottom-0 right-0 h-2.5 w-2.5 rounded-full bg-green-500 border-2 border-white dark:border-slate-950"></div>}
                          {!isOtherUserOnline && isUnread && <div className="absolute bottom-0 right-0 h-2.5 w-2.5 rounded-full bg-blue-500 border-2 border-white dark:border-slate-950"></div>}
                        </div>
                        {showExpanded && ( 
                          <div className="min-w-0 flex-1">
                            <div className="truncate font-semibold text-slate-800 dark:text-slate-100">{isGroup ? conversation.title || "Group discussion" : otherParticipant?.name || "Scholar"}</div>
                            {viewerLeft && isGroup ? (
                              <p className="mt-0.5 min-w-0 max-w-full line-clamp-1 text-sm italic text-slate-400 dark:text-slate-500">
                                You left this group
                              </p>
                            ) : latestMessage ? (
                              <p className={`mt-0.5 min-w-0 max-w-full line-clamp-1 text-sm [overflow-wrap:anywhere] ${isUnread ? "text-slate-800 font-medium dark:text-slate-200" : "text-slate-500 dark:text-slate-400"}`}>
                                {latestMessage.body}
                              </p>
                            ) : null}
                          </div>
                        )}
                      </div>
                      {showExpanded && (
                        <div className="flex shrink-0 flex-col items-end gap-1">
                          <div suppressHydrationWarning className={`text-xs ${isUnread ? "text-blue-600 font-semibold dark:text-blue-400" : "text-slate-400 dark:text-slate-500"}`}>{<SidebarTimeAgo date={conversation.lastMessageAt} />}</div>
                          {latestMessageIsMine && !isGroup ? (
                            <div className="flex items-center text-slate-400 dark:text-slate-500">
                              {isLastMessageReadByOther ? (
                                <CheckCheck className="h-3.5 w-3.5 text-blue-500 dark:text-blue-400" />
                              ) : (
                                <Check className="h-3.5 w-3.5 text-slate-400 dark:text-slate-500" />
                              )}
                            </div>
                          ) : conversation.unreadCount > 0 ? (
                            <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-blue-600 px-1.5 text-[10px] font-bold leading-none text-white">
                              {conversation.unreadCount > 99 ? "99+" : conversation.unreadCount}
                            </span>
                          ) : null}
                        </div>
                      )}
                    </div>
                  </Link>
                );
              })}
              {/* ⚡ INFINITE SCROLL sentinel: loads the next page when scrolled into view */}
              {searchResults === null && hasMore && (
                <div ref={sentinelRef} className="flex justify-center p-4">
                  {isLoadingMore && <Loader2 className="h-4 w-4 animate-spin text-slate-400 dark:text-slate-500" />}
                </div>
              )}
            </div>
          ) : showExpanded ? (
            <div className="p-4 text-center text-sm text-slate-500 dark:text-slate-400">
              {isSearching ? <Loader2 className="mx-auto h-4 w-4 animate-spin" /> : "No conversations found."}
            </div>
          ) : null
          ) : showExpanded ? (
           isAuthLoading ? (
             <ConversationSidebarSkeleton expanded={showExpanded} />
           ) : (
            <div className="p-4 text-center text-sm text-slate-500 dark:text-slate-400">Please sign in to see your conversations.</div>
           )
          ) : null
         }
       </div>
    </div>
  );
}

export default function MessagesClientLayout({ 
  children, 
  defaultOpen 
}: { 
  children: React.ReactNode;
  defaultOpen: boolean;
}) {
  // ⚡ MIRRORS src/components/layout/Sidebar.tsx: desktop and mobile track the
  // open/closed state as two SEPARATE pieces of state. Only the desktop intent
  // is cookie-persisted, so a mobile session can never overwrite the desktop
  // preference (they otherwise share one viewport-independent cookie).
  const [desktopOpen, setDesktopOpen] = useState(defaultOpen);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [isAuthLoading, setIsAuthLoading] = useState(true);

  // ⚡ ZERO CLS: `isSidebarOpen` drives what the SERVER renders, so it must be
  // correct on first paint. It is derived purely from the cookie-backed
  // `defaultOpen` prop and never from a JS-measured breakpoint — `useMediaQuery`
  // reports `false` during SSR/hydration (getServerSnapshot), so branching the
  // render on it would paint the drawer closed and then slide it open right
  // after reload. Responsive open/close is CSS (`lg:` classes), exactly like
  // Sidebar.tsx; `mobileOpen` only drives the off-canvas mobile slide.

  // Only used inside event handlers — never for rendering — so the SSR `false`
  // snapshot of useMediaQuery can never affect first paint.
  const isDesktop = useMediaQuery("(min-width: 1024px)");

  // ⚡ On /messages ONLY the mobile view swaps the drawer for an inline list, so
  // scholars don't tap a chevron just to see conversations. Desktop is
  // untouched: the drawer renders exactly as before, driven by the cookie.
  // Both are pure CSS (`lg:hidden` / `max-lg:hidden`) so SSR output still
  // matches the first paint on every viewport.
  const pathname = usePathname();
  const isInboxIndex = pathname === "/messages";

  // ⚡ /messages/new is an ordinary add/edit form that merely happens to live
  // under /messages. It must NOT inherit the two-pane conversation shell: that
  // wrapper renders `.sb-messages-page`, which triggers the global
  // `body:has(main .sb-messages-page) main { padding: 0 !important }` reset in
  // globals.css and gives the page a fixed-height `overflow-hidden` body. Both
  // are wrong for a form — it lost its page gutter and scrolled inside a
  // clipped box. Bypassing the shell here lets it behave exactly like
  // /supervisor/add and every other add/edit page.
  const isStandaloneForm = pathname === "/messages/new";

  const isSidebarOpen = desktopOpen;

  // ⚡ Setter updates whichever state the CURRENT viewport actually renders, so a
  // tap always affects what the user can see. It still runs only after
  // hydration, so it never influences SSR output.
  const setIsSidebarOpen = useCallback<
    Dispatch<SetStateAction<boolean>>
  >((action) => {
    const apply = (current: boolean) =>
      typeof action === "function"
        ? (action as (prev: boolean) => boolean)(current)
        : action;

    if (isDesktop) {
      setDesktopOpen((current) => {
        const newState = apply(current);
        if (newState !== current) {
          document.cookie = `sb-conversation-sidebar-open=${newState}; path=/; max-age=31536000`;
        }
        return newState;
      });
    } else {
      setMobileOpen((current) => apply(current));
    }
  }, [isDesktop]);

  useEffect(() => {
    supabase.auth.getUser().then(({ data: { user } }: { data: { user: User | null } }) => {
      setUser(user);
      setIsAuthLoading(false);
    });
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event: AuthChangeEvent, session: Session | null) => {
      setUser(session?.user ?? null);
      setIsAuthLoading(false);
    });
    return () => subscription.unsubscribe();
  }, []);

  // ⚡ MEASURE THE REAL NAVBAR: The fixed conversations drawer must start
  // exactly where the navbar ends. The navbar's height is not a fixed token
  // (min-h-14 on mobile, min-h-16 from `sm`, its bottom border, plus the
  // frozen-account banner can all change it), so we publish its measured
  // height as --sb-navbar-h and consume it in the classes below. The 3.5rem
  // fallback keeps the first paint correct before JS runs. On lg+ the drawer
  // is `lg:static`, so the variable only affects the fixed small-screen drawer.
  useEffect(() => {
    // ⚡ Target the top navbar by id — a plain `querySelector("nav")` would
    // match the main Sidebar's inner <nav> link list, which renders first in
    // the DOM and is ~half the viewport tall.
    const navbar = document.getElementById("sb-navbar");
    if (!navbar) return;
    const setVar = () =>
      document.documentElement.style.setProperty(
        "--sb-navbar-h",
        `${navbar.offsetHeight}px`,
      );
    setVar();
    const observer = new ResizeObserver(setVar);
    observer.observe(navbar);
    window.addEventListener("resize", setVar);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", setVar);
    };
  }, []);

  // The conversations drawer is a modal surface on mobile: Escape dismisses it
  // and the page behind it cannot scroll. Without the lock, a touch-drag on the
  // scrim scrolls the background instead of the drawer.
  useEffect(() => {
    if (!mobileOpen) return;

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMobileOpen(false);
    };
    window.addEventListener("keydown", handleKeyDown);

    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      document.body.style.overflow = previousOverflow;
    };
  }, [mobileOpen]);

  return (
    <MessagesLayoutContext.Provider value={{ isSidebarOpen, setIsSidebarOpen, mobileOpen }}>
       <div className="sb-messages-page relative flex h-[calc(100dvh-var(--sb-navbar-h,3.5rem))] min-h-[28rem] overflow-hidden lg:h-full lg:min-h-0 lg:flex-1">
          {/* ⚡ ZERO CLS: the backdrop is always mounted and fades via opacity so it
          animates in step with the drawer instead of popping. Mobile visibility
          is driven by `mobileOpen` (via CSS translate), never by a JS
          breakpoint, so SSR output already matches the first paint. */}
        {!isInboxIndex && (
          <div
            aria-hidden="true"
            onClick={() => setIsSidebarOpen(false)}
            className={`fixed inset-0 z-conversation-scrim bg-slate-950/25 backdrop-blur-[1px] transition-opacity duration-300 lg:hidden ${mobileOpen ? "opacity-100" : "pointer-events-none opacity-0"}`}
          />
        )}
        {/* ⚡ ZERO CLS: ONE ConversationSidebar is mounted, never two.
            On /messages the container simply stops being an off-canvas drawer
            below `lg` and becomes the full-width page (in-flow, no translate) —
            so mobile needs no chevron tap and no duplicate channel. At `lg`+ it
            is the original cookie-driven sidebar, untouched. All of this is CSS,
            so SSR output still matches the first paint. */}
        <div
          className={
            isInboxIndex
              ? `relative z-0 flex w-full min-h-0 flex-1 flex-col border-b border-slate-200 sb-sidebar-bg lg:static lg:z-auto lg:h-auto lg:flex-none lg:border-b-0 lg:border-r dark:border-slate-800 ${isSidebarOpen ? "lg:w-80" : "lg:w-20"}`
              : `fixed top-[var(--sb-navbar-h,3.5rem)] left-0 z-conversation-drawer h-[calc(100dvh-var(--sb-navbar-h,3.5rem))] shrink-0 lg:static lg:h-auto lg:z-auto flex-col border-r border-slate-200 sb-sidebar-bg transition-all duration-300 ease-in-out dark:border-slate-800 ${mobileOpen ? "translate-x-0" : "-translate-x-full"} lg:translate-x-0 w-80 max-w-[calc(var(--sb-min-viewport-width)-1.5rem)] ${isSidebarOpen ? "lg:w-80" : "lg:w-20"}`
          }
        >
          <Suspense fallback={
            <div className="flex items-center justify-center gap-2 p-4 text-sm text-slate-500 dark:text-slate-400">
              <Loader2 className="h-4 w-4 animate-spin" />
              {isSidebarOpen && <span>Loading conversations...</span>}
            </div>
          }>
            <ConversationSidebar user={user} isAuthLoading={isAuthLoading} isInline={isInboxIndex} />
          </Suspense>
        </div>
        {/* ⚡ /messages/new keeps the conversation sidebar on desktop, but it is a
            normal form page — not the two-pane conversation view. The global
            `body:has(main .sb-messages-page) main { padding: 0 !important }`
            reset (needed so the drawer is full-bleed) strips the root gutter, so
            the standard `.sb-shell` spacing is re-applied on THIS column only.
            Same px-4 sm:px-6 lg:px-8 / py-4 lg:py-10 as every other form. */}
        {/* `inert` while the drawer is open. The scrim alone is not enough: it
            only wins clicks landing on its own pixels, so the pane behind it —
            and any dropdown menu rendered above the scrim — stayed reachable.
            `inert` makes the whole pane non-interactive by pointer, keyboard
            and screen reader, so a tap outside the drawer always dismisses it. */}
        <div
          inert={mobileOpen ? true : undefined}
          className={`min-w-0 flex-1 flex-col overflow-hidden ${
            isInboxIndex ? "max-lg:hidden" : "flex"
          } ${isStandaloneForm ? "overflow-y-auto px-4 sm:px-6 lg:px-8 py-4 lg:py-10" : ""}`}
        >
          {children}
        </div>
      </div>
    </MessagesLayoutContext.Provider>
  );
}
