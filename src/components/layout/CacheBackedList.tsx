"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { ReactNode } from "react";
import { keepPreviousData, useQuery, useQueryClient } from "@tanstack/react-query";
import { LoadMoreSentinel } from "@/components/layout/LoadMoreSentinel";
import { defaultGetCursor, normalizePage, LIST_REVALIDATE_MS } from "@/components/layout/listPage";
import type { ListPage } from "@/components/layout/listPage";

/**
 * Cursor-paginated list whose items are owned by the React Query cache.
 *
 * Use this (not `AppendMoreList`) when other components mutate the same query
 * key, e.g. the `["feed", ...]` cache is written by `CreateSocialPostForm`
 * (prepend), `SocialPostCard` (filter), the post editor (replace) and
 * `CommentSection` (patch counters). Because the cached array is the single
 * source of truth, this component:
 *
 *  - stores a flat `T[]` under `queryKey` (the shape those writers expect),
 *  - derives the cursor from the cached items instead of component state, so an
 *    external prepend can never reset pagination back to page 1,
 *  - appends with `setQueryData` and de-duplicates by `id`,
 *  - only resets when the serialized query key changes (a real list swap).
 */
export function CacheBackedList<T extends { id: string }>({
  queryKey,
  initialItems,
  fetchPage,
  renderItem,
  chunkSize = 10,
  className,
  emptyMessage,
  emptyState,
  getCursor = defaultGetCursor,
  staleTime = LIST_REVALIDATE_MS,
  keepPreviousOnKeyChange = false,
  onLoadError,
  loadingIndicator,
  loadingSkeleton,
  showLoadMoreButton = false,
}: {
  queryKey: readonly unknown[];
  /**
   * Server-rendered first page, if the caller already has one.
   *
   * Optional on purpose: a `useQuery` treats `undefined` as "no data yet" and
   * runs `queryFn` immediately, so a list that has nothing to seed with still
   * loads on mount rather than rendering as permanently empty.
   */
  initialItems?: T[];
  /** Loads one page. Called with `undefined` for the first page. */
  fetchPage: (cursor?: string) => Promise<ListPage<T>>;
  renderItem: (item: T, index: number) => ReactNode;
  chunkSize?: number;
  className?: string;
  emptyMessage?: string;
  emptyState?: ReactNode;
  getCursor?: (items: T[]) => string | undefined;
  staleTime?: number;
  /**
   * Keep the previous key's rows on screen while the new key's first page
   * loads. Search-as-you-type uses this so changing the term never blanks the
   * list or flashes an empty state; the search bar's spinner owns progress.
   */
  keepPreviousOnKeyChange?: boolean;
  onLoadError?: (error: unknown) => void;
  loadingIndicator?: ReactNode;
  /** Optional skeleton shown while a new query key fetches its first page. */
  loadingSkeleton?: ReactNode;
  /** Render an explicit Load more button alongside the auto-load sentinel. */
  showLoadMoreButton?: boolean;
}) {
  const queryClient = useQueryClient();
  const [loadingMore, setLoadingMore] = useState(false);
  const [hasMore, setHasMore] = useState(initialItems?.length === chunkSize);

  // Keep the latest props in refs so `loadMore` (and therefore the
  // IntersectionObserver callback) stays stable. Assigned in an effect because
  // React forbids mutating refs during render.
  const getCursorRef = useRef(getCursor);
  const fetchPageRef = useRef(fetchPage);
  const onLoadErrorRef = useRef(onLoadError);
  const loadingRef = useRef(false);
  useEffect(() => {
    getCursorRef.current = getCursor;
    fetchPageRef.current = fetchPage;
    onLoadErrorRef.current = onLoadError;
  });

  // Serialized key: the only thing that means "a different list". `queryKey`
  // arrays are re-created every render, so comparing identities would reset
  // pagination constantly.
  const keyString = JSON.stringify(queryKey);
  // First-page pagination verdict per key, written by `queryFn`/`loadMore`.
  const hasMoreByKeyRef = useRef(new Map<string, boolean>());

  const { data, isPlaceholderData, isLoading, isFetching } = useQuery<T[]>({
    queryKey,
    queryFn: async () => {
      const page = normalizePage(await fetchPageRef.current(undefined));
      // Recorded once per key, so a later revisit knows whether the first page
      // was full without guessing from the (possibly appended) cached length.
      hasMoreByKeyRef.current.set(
        keyString,
        page.hasMore ?? page.items.length === chunkSize,
      );
      return page.items;
    },
    // `undefined` initialData is deliberate: `useQuery` reads it as "no data
    // yet" and fetches, where `[]` would be cached as a real (empty) result.
    initialData: initialItems,
    placeholderData: keepPreviousOnKeyChange ? keepPreviousData : undefined,
    staleTime,
    // Never silently drop already-appended pages on a background refetch.
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
  });
  const items = data ?? [];

  // Reset pagination only on a genuine list swap (key change), never because
  // `initialItems` gained a new identity from a parent re-render.
  const previousKeyRef = useRef(keyString);
  useEffect(() => {
    if (previousKeyRef.current === keyString) return;
    previousKeyRef.current = keyString;
    setHasMore(initialItems?.length === chunkSize);
  }, [keyString, initialItems, chunkSize]);

  // On the first settle for a key, take pagination from that page's own
  // `hasMore` (client-fetched searches have no `initialItems` to derive it
  // from). Skipped for placeholder rows, which still belong to the old key.
  const firstPageKeyRef = useRef<string | null>(initialItems ? keyString : null);
  useEffect(() => {
    if (isPlaceholderData || data === undefined) return;
    if (firstPageKeyRef.current === keyString) return;
    firstPageKeyRef.current = keyString;
    setHasMore(
      hasMoreByKeyRef.current.get(keyString) ?? data.length >= chunkSize,
    );
  }, [data, isPlaceholderData, keyString, chunkSize]);

  const loadMore = useCallback(async () => {
    if (loadingRef.current) return;
    loadingRef.current = true;
    setLoadingMore(true);
    try {
      const current = queryClient.getQueryData<T[]>(queryKey) ?? [];
      // Derived from the live cache, so an externally prepended/deleted row
      // never invalidates our position in the list.
      const cursor = getCursorRef.current(current);
      const page = normalizePage(await fetchPageRef.current(cursor));
      const more = page.hasMore ?? page.items.length === chunkSize;
      hasMoreByKeyRef.current.set(keyString, more);

      if (page.items.length > 0) {
        queryClient.setQueryData<T[]>(queryKey, (old = []) => {
          const seen = new Set(old.map((item) => item.id));
          return [...old, ...page.items.filter((item) => !seen.has(item.id))];
        });
      }
      setHasMore(more);
    } catch (error) {
      onLoadErrorRef.current?.(error);
      setHasMore(false);
    } finally {
      loadingRef.current = false;
      setLoadingMore(false);
    }
  }, [queryKey, keyString, chunkSize, queryClient]);

  const showSkeleton =
    Boolean(loadingSkeleton) &&
    !loadingMore &&
    (isLoading || (isFetching && !keepPreviousOnKeyChange && items.length === 0));
  const showEmpty = !showSkeleton && items.length === 0 && !loadingMore;

  return (
    <div className={className}>
      {showSkeleton ? (
        loadingSkeleton
      ) : showEmpty ? (
        (emptyState ?? (
          <div className="rounded-[24px] border border-dashed border-slate-200 bg-white/80 py-12 text-center">
            <p className="font-medium text-slate-500">{emptyMessage}</p>
          </div>
        ))
      ) : (
        <>
          {items.map(renderItem)}
          <LoadMoreSentinel onVisible={loadMore} disabled={!hasMore || loadingMore} />
          {loadingMore
            ? (loadingIndicator ?? (
                <div className="py-4 text-center text-sm text-slate-500">
                  Loading more...
                </div>
              ))
            : showLoadMoreButton && hasMore ? (
                <div className="flex justify-center pt-2">
                  <button
                    type="button"
                    onClick={loadMore}
                    className="sb-button-soft px-5 py-2 text-sm"
                  >
                    Load more
                  </button>
                </div>
              ) : null}
        </>
      )}
    </div>
  );
}
