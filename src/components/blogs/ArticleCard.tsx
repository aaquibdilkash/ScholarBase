"use client";
import { VoteButton } from "@/components/interactions/VoteButton";
import { BookmarkButton } from "@/components/interactions/BookmarkButton";
import ListPageCardShell from "@/components/cards/ListPageCardShell";
import { CollapsibleMediaBody } from "@/components/cards/CollapsibleMediaBody";
import { ReportMenu } from "@/components/cards/ReportMenu";
import OwnerActionsDropdown from "@/components/cards/OwnerActionsDropdown";
import { deleteArticle } from "@/app/actions/blog";
import type { ArticleWithAuthor } from "@/types/cards";
import { removeFromList } from "@/utils/cacheMutation";
import { useQueryClient } from "@tanstack/react-query";
import { useToast } from "@/components/ui/Toast";
import { actionErrorMessage, friendlyActionError } from "@/lib/utils";

export function ArticleCard({
  article,
  currentUserId,
  priority = false,
}: {
  article: ArticleWithAuthor;
  currentUserId?: string;
  priority?: boolean;
}) {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const isOwner = currentUserId === article.authorId;
  const isFollowing = (article.author?.followers?.length ?? 0) > 0;

  const initialUserVote =
    article.votes && article.votes.length > 0
      ? article.votes[0].voteType
      : null;
  // Share payload: mirror blogs/[slug]/page.tsx generateMetadata().
  const shareTitle = article.title;
  const shareText = article.excerpt || article.title;

  return (
    <ListPageCardShell
      authorHref={`/scholars/${article.authorId}`}
      authorName={article.author?.name || "Scholar"}
      authorId={article.authorId}
      isFollowing={isFollowing}
      currentUserId={currentUserId}
      authorHandle={article.author?.handle || undefined}
      authorAvatarUrl={article.author?.avatarUrl || undefined}
      authorVerified={!!article.author?.institutionVerifiedAt}
      isFrozen={article.isFrozen ?? false}
      frozenEntityId={article.id}
      frozenModule="ARTICLE_PAGE"
      frozenEntityType="POST"
      frozenOwnerId={article.author?.id ?? null}
      frozenHasActiveAppeal={article.hasActiveAppeal ?? false}
      detailPageHref={`/blogs/${article.slug}`}
      shareTitle={shareTitle}
      shareText={shareText}
      managementControls={
        isOwner && (
          <OwnerActionsDropdown
            editHref={`/blogs/${article.slug}/edit`}
            isOwner={true}
            editLabel="Edit"
            deleteLabel="Delete"
            onDelete={async () => {
              try {
                const response = await deleteArticle(article.id);
                if (!response?.success || !response.data) {
                  toast({
                    title: "Error",
                    description: actionErrorMessage(
                      response,
                      "Failed to delete article.",
                    ),
                    variant: "destructive",
                  });
                  return { refresh: false };
                }
                removeFromList<ArticleWithAuthor>(
                  queryClient,
                  ["articles"],
                  response.data.deletedId,
                );
                toast({
                  title: "Success",
                  description: "Blog deleted successfully.",
                });
                return { refresh: false };
              } catch (error) {
                const message = friendlyActionError(error, "Unknown error");
                toast({
                  title: "Error",
                  description: message,
                  variant: "destructive",
                });
                return { refresh: false };
              }
            }}
          />
        )
      }
      footerVoteButton={
        <VoteButton
          frozen={article.isFrozen === true}
          targetId={article.id}
          module="ARTICLE"
          initialTotalVotes={article.totalVotes}
          initialUserVote={initialUserVote}
          isOwnContent={isOwner}
        />
      }
      footerBookmarkButton={
        <BookmarkButton
          frozen={article.isFrozen === true}
          targetId={article.id}
          module="ARTICLE"
          initialTotalBookmarks={article.totalBookmarks ?? 0}
          initialIsBookmarked={
            Array.isArray(article.bookmarks) && article.bookmarks.length > 0
          }
        />
      }
      footerCommentsHref={`/blogs/${article.slug}`}
      footerCommentsCount={article.totalComments}
      footerReportMenu={
        <ReportMenu
          entityId={article.id}
          entityType="POST"
          module="ARTICLE_PAGE"
          ownerId={article.author?.id ?? article.authorId ?? null}
          currentUserId={currentUserId ?? null}
          isFrozen={article.isFrozen ?? false}
          hasActiveAppeal={article.hasActiveAppeal ?? false}
        />
      }
      createdDate={article.createdAt}
      editedDate={
        article.editedAt && article.editedAt > article.createdAt
          ? article.editedAt
          : undefined
      }
      noBodyLink={true}
      constrainBody={false}
    >
      <CollapsibleMediaBody
        href={`/blogs/${article.slug}`}
        imageUrl={article.imageUrl}
        priority={priority}
        header={
          <h2 className="mb-2 break-words [overflow-wrap:anywhere] text-lg font-semibold leading-tight text-slate-950 transition-colors group-hover:text-blue-700 dark:text-slate-50 dark:group-hover:text-blue-300">
            {article.title}
          </h2>
        }
        text={article.excerpt ?? ""}
        contentKey={`${article.excerpt ?? ""}|${article.imageUrl ?? ""}`}
        textClassName="text-base text-slate-600 dark:text-slate-300"
      />
    </ListPageCardShell>
  );
}
