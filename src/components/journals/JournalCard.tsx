"use client";

import Link from "next/link";
import { useQueryClient } from "@tanstack/react-query";
import { removeFromList } from "@/utils/cacheMutation";
import { VoteButton } from "@/components/interactions/VoteButton";
import { BookmarkButton } from "@/components/interactions/BookmarkButton";
import ListPageCardShell from "@/components/cards/ListPageCardShell";
import OwnerActionsDropdown from "@/components/cards/OwnerActionsDropdown";
import { ReportMenu } from "@/components/cards/ReportMenu";
import { deleteJournal } from "@/app/actions/journals";
import { useToast } from "@/components/ui/Toast";
import { actionErrorMessage, friendlyActionError } from "@/lib/utils";
import { StarRating } from "@/components/ui/StarRating";
import { RichContent } from "@/components/content/RichContent";
import { SafeExternalLink } from "@/components/ui/SafeExternalLink";
import type { JournalWithAuthor } from "@/types/cards";
import { stripHtmlTags } from "@/lib/html";

const CHIP_BASE = "rounded-full px-3 py-1 text-xs font-semibold";
const CHIP_COLORS = {
  neutral: `${CHIP_BASE} bg-slate-100 text-slate-700 dark:bg-slate-700 dark:text-slate-200`,
  identifier: `${CHIP_BASE} bg-cyan-100 text-cyan-800 dark:bg-cyan-500/20 dark:text-cyan-200`,
  blue: `${CHIP_BASE} bg-blue-100 text-blue-700 dark:bg-blue-500/20 dark:text-blue-300`,
  purple: `${CHIP_BASE} bg-purple-100 text-purple-700 dark:bg-purple-500/20 dark:text-purple-300`,
  green: `${CHIP_BASE} bg-green-100 text-green-700 dark:bg-green-500/20 dark:text-green-300`,
  amber: `${CHIP_BASE} bg-amber-100 text-amber-700 dark:bg-amber-500/20 dark:text-amber-300`,
  orange: `${CHIP_BASE} bg-orange-100 text-orange-700 dark:bg-orange-500/20 dark:text-orange-300`,
};

export function JournalCard({
  journal,
  currentUserId,
  viewWebsiteHref,
  matchRank,
}: {
  journal: JournalWithAuthor;
  currentUserId?: string;
  viewWebsiteHref?: string;
  matchRank?: number;
}) {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const isOwner = currentUserId === journal.authorId;
  const isAnonymous = journal.isAnonymous === true;
  const isFollowing = (journal.author?.followers?.length ?? 0) > 0;
  const userVote: "UPVOTE" | "DOWNVOTE" | null =
    (journal.votes || [])[0]?.voteType ?? null;
  const reviewCount = journal.reviewCount ?? 0;

  const avgRating =
    reviewCount > 0 ? (journal.ratingSum ?? 0) / reviewCount : 0;

  // Community-generated summary: survives the author-body tombstone, so it is
  // passed as `preservedContent` and reused inside the live card body.
  const ratingSummary =
    reviewCount > 0 ? (
      <div className="flex min-w-0 flex-wrap items-center gap-3 rounded-xl border border-slate-100 bg-white p-3 dark:border-slate-800 dark:bg-slate-900">
        <StarRating rating={avgRating} size="sm" />
        <div className="text-sm">
          <span className="font-semibold">{avgRating.toFixed(1)}</span>
          <span className="text-slate-500"> / 5</span>
        </div>
        <span className="text-slate-500 text-xs">
          ({reviewCount} review
          {reviewCount !== 1 ? "s" : ""})
        </span>
      </div>
    ) : null;

  const websiteUrl =
    typeof viewWebsiteHref === "string"
      ? viewWebsiteHref
      : (journal.website as string | null | undefined);
  // Share payload: mirror journals/[id]/page.tsx generateMetadata().
  const shareTitle = journal.title;
  const shareText =
    stripHtmlTags(journal.about || "").trim() ||
    `${journal.title}${journal.publisher ? ` by ${journal.publisher}` : ""}${
      journal.issn ? ` (ISSN ${journal.issn})` : ""
    }`;

  return (
    <ListPageCardShell
      authorHref={isAnonymous ? undefined : `/scholars/${journal.author?.id}`}
      authorName={
        isAnonymous ? "Anonymous Scholar" : journal.author?.name || "Scholar"
      }
      authorId={isAnonymous ? undefined : journal.authorId}
      isFollowing={isAnonymous ? false : isFollowing}
      currentUserId={currentUserId}
      authorHandle={
        isAnonymous ? undefined : journal.author?.handle || undefined
      }
      authorAvatarUrl={
        isAnonymous ? null : journal.author?.avatarUrl || undefined
      }
      authorVerified={!isAnonymous && !!journal.author?.institutionVerifiedAt}
      isFrozen={journal.isFrozen ?? false}
      frozenEntityId={journal.id}
      frozenModule="JOURNAL"
      frozenEntityType="POST"
      frozenOwnerId={journal.author?.id ?? null}
      frozenHasActiveAppeal={journal.hasActiveAppeal ?? false}
      detailPageHref={`/journal-finder/${journal.id}`}
      shareTitle={shareTitle}
      shareText={shareText}
      noBodyLink={true}
      managementControls={
        isOwner && (
          <OwnerActionsDropdown
            editHref={`/journal-finder/${journal.id}/edit`}
            isOwner={true}
            editLabel="Edit Journal"
            deleteLabel="Delete"
            onDelete={async () => {
              try {
                const response = await deleteJournal(journal.id);
                if (!response?.success || !response.data) {
                  toast(
                    actionErrorMessage(response, "Failed to delete journal."),
                    "error",
                  );
                  return { refresh: false };
                }
                removeFromList<JournalWithAuthor>(
                  queryClient,
                  ["journals"],
                  response.data.deletedId,
                );
                toast("Journal deleted successfully.", "success");
                return { refresh: false };
              } catch (error) {
                const message = friendlyActionError(error, "Unknown error");
                toast(message, "error");
                return { refresh: false };
              }
            }}
          />
        )
      }
      createdDate={journal.createdAt}
      editedDate={
        journal.editedAt && journal.editedAt > journal.createdAt
          ? journal.editedAt
          : undefined
      }
      footerVoteButton={
        <VoteButton
          frozen={journal.isFrozen === true}
          targetId={journal.id}
          module="JOURNAL"
          initialTotalVotes={journal.totalVotes}
          initialUserVote={userVote}
          isOwnContent={isOwner}
        />
      }
      footerBookmarkButton={
        <BookmarkButton
          frozen={journal.isFrozen === true}
          targetId={journal.id}
          module="JOURNAL"
          initialTotalBookmarks={journal.totalBookmarks ?? 0}
          initialIsBookmarked={
            Array.isArray(journal.bookmarks) && journal.bookmarks.length > 0
          }
        />
      }
      footerCommentsHref={`/journal-finder/${journal.id}`}
      footerCommentsCount={journal.totalComments}
      footerReportMenu={
        <ReportMenu
          entityId={journal.id}
          entityType="POST"
          module="JOURNAL"
          ownerId={journal.author?.id ?? journal.authorId ?? null}
          currentUserId={currentUserId ?? null}
          isFrozen={journal.isFrozen ?? false}
          hasActiveAppeal={journal.hasActiveAppeal ?? false}
        />
      }
      bodyBottomContent={
        <div className="mt-4 flex flex-col gap-3 sm:flex-row">
            <SafeExternalLink
              url={websiteUrl}
              onClick={(e) => e.stopPropagation()}
              className="sb-button-primary flex-1 px-4 py-2 text-center text-xs"
            >
              View Website
            </SafeExternalLink>
          
        </div>
      }
    >
      <Link
        href={`/journal-finder/${journal.id}`}
        prefetch={false}
        className="block group"
      >
        {matchRank != null && (
          <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
            Best match {matchRank}
          </p>
        )}
        <h2 className="mb-2 break-words [overflow-wrap:anywhere] text-lg font-semibold leading-tight text-slate-950 dark:text-slate-50">
          {journal.title}
        </h2>

        <div className="mb-2 flex flex-wrap items-center gap-2 text-xs text-slate-500">
          {journal.subjectArea && (
            <span className={`${CHIP_COLORS.purple} max-w-full break-words [overflow-wrap:anywhere]`}>
              {journal.subjectArea}
            </span>
          )}
          {journal.publisher && (
            <span className={`${CHIP_COLORS.blue} max-w-full break-words [overflow-wrap:anywhere]`}>
              {journal.publisher}
            </span>
          )}
          {journal.issn && (
            <span className={CHIP_COLORS.identifier}>
              ISSN-L: {journal.issn}
            </span>
          )}
          {journal.printIssn && (
            <span className={CHIP_COLORS.identifier}>
              Print ISSN: {journal.printIssn}
            </span>
          )}
          {journal.electronicIssn && (
            <span className={CHIP_COLORS.identifier}>
              e-ISSN: {journal.electronicIssn}
            </span>
          )}
          {journal.openAlexDoajListed && (
            <span className={CHIP_COLORS.green}>
              DOAJ listed
            </span>
          )}
          {journal.jcrImpactFactor != null ? (
            <span className={CHIP_COLORS.amber}>
              JCR IF: {journal.jcrImpactFactor}
              {journal.jcrYear ? ` (${journal.jcrYear})` : ""}
            </span>
          ) : journal.impactFactor != null ? (
            <span className={CHIP_COLORS.amber}>
              IF: {journal.impactFactor}
            </span>
          ) : null}
          {journal.jcrQuartile && journal.jcrQuartile !== "NONE" && (
            <span className={CHIP_COLORS.amber}>
              JCR Q: {journal.jcrQuartile}
              {journal.jcrYear ? ` (${journal.jcrYear})` : ""}
            </span>
          )}
          {journal.scopusQuartile && journal.scopusQuartile !== "NONE" && (
            <span className={CHIP_COLORS.green}>
              Scopus: {journal.scopusQuartile}
            </span>
          )}
          {journal.scopusIndexStatus === "VERIFIED" && (
            <span className={CHIP_COLORS.green}>
              Scopus indexed
            </span>
          )}
          {journal.scopusIndexStatus === "STALE" && (
            <span className={CHIP_COLORS.amber}>
              Formerly covered by Scopus
            </span>
          )}
          {journal.abdcRanking && journal.abdcRanking !== "NONE" && (
            <span className={CHIP_COLORS.purple}>
              ABDC: {journal.abdcRanking.replace("_STAR", "*")}
              {journal.abdcYear ? ` (${journal.abdcYear})` : ""}
            </span>
          )}
          {journal.wosIndex && journal.wosIndex !== "NONE" && (
            <span className={CHIP_COLORS.blue}>
              WoS: {journal.wosIndex}
            </span>
          )}
          {journal.wosQuartile && journal.wosQuartile !== "NONE" && (
            <span className={CHIP_COLORS.blue}>
              WoS Q: {journal.wosQuartile}
            </span>
          )}
          {journal.sjrQuartile && journal.sjrQuartile !== "NONE" && (
            <span className={CHIP_COLORS.orange}>
              SJR Q: {journal.sjrQuartile}
              {journal.sjrYear ? ` (${journal.sjrYear})` : ""}
            </span>
          )}
          {journal.sjrScore != null && (
            <span className={CHIP_COLORS.orange}>
              SJR: {journal.sjrScore}
              {journal.sjrYear ? ` (${journal.sjrYear})` : ""}
            </span>
          )}
          {journal.citeScore != null && (
            <span className={CHIP_COLORS.blue}>
              CiteScore: {journal.citeScore}
            </span>
          )}
        </div>

        <RichContent
          content={journal.about}
          className="text-sm leading-relaxed text-slate-600 dark:text-slate-300"
        />
        {journal.aboutGeneratedAt && (
          <p className="mt-1 text-xs text-slate-500">
            AI-generated summary; verify with the source
          </p>
        )}

        {ratingSummary ?? (
          <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50 p-3 text-center text-sm text-slate-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-400">
            No reviews yet.
          </div>
        )}
      </Link>
    </ListPageCardShell>
  );
}
