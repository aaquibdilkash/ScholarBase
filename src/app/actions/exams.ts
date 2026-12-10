"use server";

import type { ExamWithAuthor } from "@/types/cards";
import type { FilterValues } from "@/lib/list-filters/types";

import {
  loadContentPage,
  revalidateContent,
} from "@/lib/tri-split/modules/registry";
import { revalidateBookmarkersForDeletedContent } from "@/lib/tri-split/modules/profile-tab";
import { hideContentActivity } from "@/lib/activity";

import { cache } from "react";

import prisma from "@/lib/db";
import { resolvePostDeletePermission } from "@/lib/deletion";
import { getActiveUser, requireCurrentUser, isAuthorizedOrAdmin } from "@/lib/auth";
import { enforceRateLimit } from "@/lib/rate-limit";
import { readFormValue, readOptionalFormValue, assertRichTextWithinLimit } from "@/lib/form";
import { notifyFollowersOfActivity, deleteAllNotificationsForContent } from "@/lib/notifications";
import { validateExternalUrl } from "@/lib/external-url";
import { COMMENT_PAGE_SIZE, MAX_EXAM_DESCRIPTION } from "@/lib/constants";
import { VISIBLE_PARENT_COMMENT_WHERE } from "@/lib/comment-visibility";
import {
  getExamPostTypeMeta,
  parseExamPostType,
  type ExamPostTypeValue,
} from "@/lib/exams/post-types";

type ResolvedPostType = { postType: ExamPostTypeValue } | { error: string };
type ResolvedExamDeadline = { deadline: Date | null } | { error: string };

/**
 * Resolves the post type for a create or edit.
 *
 * On edit, an omitted field preserves the stored post type. Accepts `postType`
 * (and legacy `kind` from stale cached forms during deploys).
 */
function resolvePostType(
  formData: FormData,
  existing?: { postType: ExamPostTypeValue },
): ResolvedPostType {
  const submitted =
    readOptionalFormValue(formData, "postType") ??
    readOptionalFormValue(formData, "kind");
  const postType =
    submitted === null
      ? (existing?.postType ?? "RESULT_NOTIFICATION")
      : parseExamPostType(submitted);
  if (!postType) return { error: "Choose a valid post type." };
  return { postType };
}

/**
 * Resolves the date/deadline according to the post type's `deadlineMode`:
 * - `none` (Result Notification, Cut-off, City Intimation): always `null`
 * - `required` (Exam Notification): must be a valid date
 * - `optional` (Correction Window, Exam Schedule, Admit Card, Answer Key, Counselling, Other): optional valid date
 */
function resolveExamDeadline(
  formData: FormData,
  postType: ExamPostTypeValue,
): ResolvedExamDeadline {
  const meta = getExamPostTypeMeta(postType);
  if (meta.deadlineMode === "none") return { deadline: null };

  const raw = readFormValue(formData, "deadline");
  if (!raw) {
    if (meta.deadlineMode === "required") {
      return {
        error: "Last Date to Apply is required for an exam notification.",
      };
    }
    return { deadline: null };
  }

  const deadline = new Date(raw);
  if (Number.isNaN(deadline.getTime())) {
    return { error: "Invalid date." };
  }
  return { deadline };
}

/**
 * Loads one page of exam rows for the *current* viewer.
 *
 * Identity comes from the session, server-side — never from a client argument.
 * The cached viewer-agnostic batch plus the single-statement live overlay live
 * in `@/lib/tri-split/modules/registry`.
 */
export async function getExams(
  q?: string,
  limit = 10,
  cursor?: string,
  filters?: FilterValues,
  sort?: string,
) {
  return loadContentPage("EXAM", {
    query: q,
    pageSize: limit,
    cursor,
    filters,
    sort,
  }) as Promise<ExamWithAuthor[]>;
}

export const getExam = cache(async (id: string, userId?: string) => {
  return prisma.exam.findUnique({
    where: { id, isDeleted: false },
    select: {
      id: true,
      title: true,
      description: true,
      postType: true,
      category: true,
      conductingBody: true,
      session: true,
      deadline: true,
      notificationLink: true,
      checkOrApplyLink: true,
      createdAt: true,
      updatedAt: true,
      editedAt: true,
      authorId: true,
      author: {
        select: {
          id: true,
          name: true,
          handle: true,
          avatarUrl: true,
          institutionVerifiedAt: true,
          followers: userId
            ? { where: { followerId: userId }, select: { followerId: true } }
            : false,
        },
      },
      totalVotes: true,
      totalBookmarks: true,
      isFrozen: true,
      hasActiveAppeal: true,
      isDeleted: true,
      deletedByType: true,
      totalComments: true,
      votes: userId ? { where: { userId }, select: { voteType: true } } : false,
      bookmarks: userId ? { where: { userId }, select: { id: true } } : false,
      comments: {
        where: VISIBLE_PARENT_COMMENT_WHERE,
        // LAZY PAGINATION: first page of parents only; replies load on demand.
        orderBy: { createdAt: "desc" },
        take: COMMENT_PAGE_SIZE + 1,
        select: {
          isDeleted: true,
          isFrozen: true,
          hasActiveAppeal: true,
          deletedByType: true,
          id: true,
          content: true,
          createdAt: true,
          updatedAt: true,
          editedAt: true,
          parentId: true,
          authorId: true,
          author: {
            select: { id: true, name: true, handle: true, avatarUrl: true, institutionVerifiedAt: true },
          },
          totalVotes: true,
          totalReplies: true,
          votes: userId
            ? { where: { userId }, select: { voteType: true } }
            : false,
          mentions: true,
        },
      },
    },
  });
});

export async function createExam(formData: FormData) {
  const auth = await getActiveUser("Please log in to submit exam details.");
  if (auth.frozen) return { success: false, error: auth.message, message: auth.message };
  const user = auth.user;
  const writeLimit = await enforceRateLimit({ namespace: "exam:create", key: user.id, limit: 10, window: "10 m" });
  if (!writeLimit.allowed) return { success: false as const, error: writeLimit.error };

  const title = readFormValue(formData, "title");
  const description = readFormValue(formData, "description");
  assertRichTextWithinLimit(description, MAX_EXAM_DESCRIPTION, "Description");
  const resolvedPostType = resolvePostType(formData);
  if ("error" in resolvedPostType) return { success: false, message: resolvedPostType.error };
  const { postType } = resolvedPostType;
  const resolvedDeadline = resolveExamDeadline(formData, postType);
  if ("error" in resolvedDeadline) {
    return { success: false, message: resolvedDeadline.error };
  }
  const { deadline } = resolvedDeadline;
  const meta = getExamPostTypeMeta(postType);
  const category = readOptionalFormValue(formData, "category");
  const conductingBody = readOptionalFormValue(formData, "conductingBody");
  const session = readOptionalFormValue(formData, "session");
  const notificationLink = readOptionalFormValue(formData, "notificationLink");
  const checkOrApplyLink = readOptionalFormValue(formData, "checkOrApplyLink");
  let safeNotificationLink: string | null;
  let safeCheckOrApplyLink: string | null;
  try {
    safeNotificationLink = validateExternalUrl(notificationLink, "Notification link");
    safeCheckOrApplyLink = validateExternalUrl(
      checkOrApplyLink,
      meta.actionFieldLabel,
    );
  } catch (err) {
    return { success: false, message: err instanceof Error ? err.message : "Invalid URL." };
  }

  const exam = await prisma.$transaction(async (tx) => {
    const newExam = await tx.exam.create({
      data: {
        title,
        description,
        postType,
        category,
        conductingBody,
        session,
        deadline,
        notificationLink: safeNotificationLink,
        checkOrApplyLink: safeCheckOrApplyLink,
        authorId: user.id,
      },
      include: {
        author: {
          select: {
            id: true,
            name: true,
            handle: true,
            avatarUrl: true,
            institutionVerifiedAt: true,
            followers: { where: { followerId: user.id }, select: { followerId: true } },
          },
        },
        votes: { where: { userId: user.id }, select: { voteType: true } },
        bookmarks: { where: { userId: user.id }, select: { id: true } },
      },
    });

    await tx.userActivity.create({
      data: {
        userId: user.id,
        action: "PUBLISHED",
        moduleType: "EXAM",
        entityId: newExam.id,
        entityTitle: `${newExam.title}|||${postType}`,
      },
    });
    await tx.user.update({
      where: { id: user.id },
      data: { examCount: { increment: 1 } },
    });

    return newExam;
  });

  await notifyFollowersOfActivity({
    actorId: user.id,
    type: "content-published",
    targetType: "Exam",
    targetId: exam.id,
    title: `${user.email?.split("@")[0] || "Someone"} posted a new ${meta.activityNoun}`,
    body: `${title}${category ? ` (${category})` : ""}${conductingBody ? ` - ${conductingBody}` : ""}${
      deadline && meta.deadlineDisplayPrefix
        ? ` - ${meta.deadlineDisplayPrefix} ${deadline.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}`
        : ""
    }`,
  });

  // Purge the cached exam pages: publish must be visible at once, not after the TTL.
  revalidateContent("EXAM", user.id);

  return { success: true, data: exam };
}

export async function updateExam(formData: FormData, examId: string) {
  // Frozen owners may edit (to correct content before appealing).
  const user = await requireCurrentUser("Log in to edit this exam post.");
  const writeLimit = await enforceRateLimit({ namespace: "exam:edit", key: user.id, limit: 20, window: "10 m" });
  if (!writeLimit.allowed) return { success: false as const, error: writeLimit.error };

  const title = readFormValue(formData, "title");
  const description = readFormValue(formData, "description");
  assertRichTextWithinLimit(description, MAX_EXAM_DESCRIPTION, "Description");
  const category = readOptionalFormValue(formData, "category");
  const conductingBody = readOptionalFormValue(formData, "conductingBody");
  const session = readOptionalFormValue(formData, "session");
  const notificationLink = readOptionalFormValue(formData, "notificationLink");
  const checkOrApplyLink = readOptionalFormValue(formData, "checkOrApplyLink");

  const exam = await prisma.exam.findUnique({
    where: { id: examId },
    select: { authorId: true, postType: true },
  });

  if (!exam) {
    throw new Error("Exam post not found.");
  }
  if (!(await isAuthorizedOrAdmin(exam.authorId, user.id))) {
    throw new Error("Not authorized to edit this exam post.");
  }

  const resolvedPostType = resolvePostType(formData, {
    postType: exam.postType,
  });
  if ("error" in resolvedPostType) return { success: false, message: resolvedPostType.error };
  const { postType } = resolvedPostType;
  const resolvedDeadline = resolveExamDeadline(formData, postType);
  if ("error" in resolvedDeadline) {
    return { success: false, message: resolvedDeadline.error };
  }
  const { deadline } = resolvedDeadline;
  const meta = getExamPostTypeMeta(postType);

  let safeNotificationLink: string | null;
  let safeCheckOrApplyLink: string | null;
  try {
    safeNotificationLink = validateExternalUrl(notificationLink, "Notification link");
    safeCheckOrApplyLink = validateExternalUrl(
      checkOrApplyLink,
      meta.actionFieldLabel,
    );
  } catch (err) {
    return { success: false, message: err instanceof Error ? err.message : "Invalid URL." };
  }

  const updatedExam = await prisma.exam.update({
    where: { id: examId },
    data: {
      title,
      description,
      postType,
      category,
      conductingBody,
      session,
      deadline,
      notificationLink: safeNotificationLink,
      checkOrApplyLink: safeCheckOrApplyLink,
      editedAt: new Date(),
    },
  });

  // Purge the cached exam pages: edit must be visible at once, not after the TTL.
  revalidateContent("EXAM", exam.authorId);

  return { success: true, data: updatedExam };
}

export async function deleteExam(examId: string) {
  // Frozen owners may delete own content (read/edit/delete allowed, create blocked).
  const user = await requireCurrentUser("Log in to delete this exam post.");
  const writeLimit = await enforceRateLimit({ namespace: "exam:delete", key: user.id, limit: 20, window: "10 m" });
  if (!writeLimit.allowed) return { success: false as const, error: writeLimit.error };

  const exam = await prisma.exam.findUnique({
    where: { id: examId },
    select: { authorId: true, totalVotes: true, totalComments: true },
  });

  if (!exam) {
    throw new Error("Exam post not found.");
  }
  const deletedByType = await resolvePostDeletePermission(
    user.id,
    exam.authorId,
  );

  await prisma.$transaction(async (tx) => {
    await tx.exam.update({
      where: { id: examId },
      data: { isDeleted: true, deletedByType, deletedById: user.id },
    });

    await tx.user.update({
      where: { id: exam.authorId },
      data: { examCount: { decrement: 1 } },
    });

    if (exam.totalVotes !== 0) {
      await tx.user.update({
        where: { id: exam.authorId },
        data: { reputation: { decrement: exam.totalVotes } },
      });
    }

    // Hide this content's activity so a deleted post stops appearing in
    // anyone's activity feed at once (not after the cache TTL).
    await hideContentActivity(tx, "EXAM", examId);

    // Delete every notification pointing at this post and its comments.
    await deleteAllNotificationsForContent(tx, "EXAM", examId);
  });

  // Purge the cached exam pages: soft delete must be visible at once, not after the TTL.
  revalidateContent("EXAM", exam.authorId);

  // Purge every bookmarker's Bookmarks tab so a soft-deleted post stops
  // inflating their bookmark count or showing a phantom "show more" arrow.
  await revalidateBookmarkersForDeletedContent("EXAM", examId);

  return {
    success: true,
    data: {
      deletedId: examId,
      isDeleted: true as const,
      deletedByType,
      totalComments: exam.totalComments,
    },
  };
}
