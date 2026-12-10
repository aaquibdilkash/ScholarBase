"use server";

import type { AdmissionWithAuthor } from "@/types/cards";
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
import { readFormValue, readOptionalShortText, assertRichTextWithinLimit } from "@/lib/form";
import { notifyFollowersOfActivity, deleteAllNotificationsForContent } from "@/lib/notifications";
import { validateExternalUrl } from "@/lib/external-url";
import {
  COMMENT_PAGE_SIZE,
  MAX_ADMISSION_DEPARTMENT,
  MAX_ADMISSION_DESCRIPTION,
  MAX_ADMISSION_LOCATION,
} from "@/lib/constants";
import { parseAdmissionLevel } from "@/lib/admissions";
import { VISIBLE_PARENT_COMMENT_WHERE } from "@/lib/comment-visibility";
import { promoteContentImages, findRemovedImagePaths } from "@/lib/content-images";
import { extractCoverImagePath, deleteContentImagePaths } from "@/lib/supabase-storage";

function readAdmissionDeadline(formData: FormData, isRolling: boolean): Date | null {
  if (isRolling) return null;
  const raw = readFormValue(formData, "deadline");
  if (!raw) {
    throw new Error("Last Date to Apply is required unless applications are rolling.");
  }
  const deadline = new Date(raw);
  if (Number.isNaN(deadline.getTime())) {
    throw new Error("Invalid last date to apply.");
  }
  return deadline;
}

/**
 * Loads one page of admission rows for the
 * *current* viewer.
 *
 * Identity comes from the session, server-side — never from a client argument.
 * (This loader used to accept `userId` from the browser, so any caller could
 * read another user's vote / bookmark / follow state.)
 *
 * The cached viewer-agnostic batch plus the single-statement live overlay live
 * in `@/lib/tri-split/modules/registry`.
 */
export async function getAdmissions(
  q?: string,
  limit = 10,
  cursor?: string,
  filters?: FilterValues,
  sort?: string,
) {
  return loadContentPage("ADMISSION", {
    query: q,
    pageSize: limit,
    cursor,
    filters,
    sort,
  }) as Promise<AdmissionWithAuthor[]>;
}

export const getAdmission = cache(async (id: string, userId?: string) => {
  return prisma.admission.findUnique({
    where: { id, isDeleted: false },
    select: {
      id: true,
      university: true,
      department: true,
      location: true,
      level: true,
      deadline: true,
      isRolling: true,
      description: true,
      imageUrl: true,
      notificationLink: true,
      applyLink: true,
      createdAt: true,
      editedAt: true,
      authorId: true,
      author: {
        select: {
          id: true,
          name: true,
          handle: true,
          avatarUrl: true, institutionVerifiedAt: true,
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
          parentId: true,
          authorId: true,
          author: {
            select: {
              id: true,
              name: true,
              handle: true,
              avatarUrl: true, institutionVerifiedAt: true,
            },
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

export async function createAdmission(formData: FormData) {
  const auth = await getActiveUser("Please log in to submit details.");
  if (auth.frozen) return { success: false, error: auth.message, message: auth.message };
  const user = auth.user;
  const writeLimit = await enforceRateLimit({ namespace: "admission:create", key: user.id, limit: 10, window: "10 m" });
  if (!writeLimit.allowed) return { success: false as const, error: writeLimit.error };

  const university = readFormValue(formData, "university");
  const department = readOptionalShortText(
    formData,
    "department",
    MAX_ADMISSION_DEPARTMENT,
    "Department",
  );
  const location = readOptionalShortText(
    formData,
    "location",
    MAX_ADMISSION_LOCATION,
    "Location",
  );
  const level = parseAdmissionLevel(readFormValue(formData, "level"));
  const isRolling = formData.get("isRolling") === "on";
  const deadline = readAdmissionDeadline(formData, isRolling);
  const description = readFormValue(formData, "description");
  assertRichTextWithinLimit(description, MAX_ADMISSION_DESCRIPTION, "Description");
  const notificationLink = readFormValue(formData, "notificationLink");
  const applyLink = readFormValue(formData, "applyLink");
  const coverImageUrl = formData.get("coverImageUrl") as string | null;
  let safeNotificationLink: string | null;
  let safeApplyLink: string | null;
  try {
    safeNotificationLink = validateExternalUrl(notificationLink, "Notification link");
    safeApplyLink = validateExternalUrl(applyLink, "Apply link", undefined, true);
  } catch (err) {
    return { success: false, message: err instanceof Error ? err.message : "Invalid URL." };
  }

  if (!notificationLink || !applyLink) {
    throw new Error("Notification and Apply links are required.");
  }

  // Promote the draft cover image to published before the row is created.
  const promoted = await promoteContentImages({
    coverKind: "admission-cover",
    inlineKind: "admission-inline",
    imageUrl: coverImageUrl || undefined,
    html: description,
    userId: user.id,
  });
  if (!promoted.ok) {
    return { success: false, error: promoted.error, message: promoted.error };
  }
  const { coverUrl, publishedHtml } = promoted;

  const admission = await prisma.$transaction(async (tx) => {
    const newAdmission = await tx.admission.create({
      data: {
        university,
        department,
        location,
        level,
        deadline,
        isRolling,
        description: publishedHtml,
        imageUrl: coverUrl,
        notificationLink: safeNotificationLink,
        applyLink: safeApplyLink,
        authorId: user.id,
      },
      include: { author: { select: { id: true, name: true, handle: true, avatarUrl: true, institutionVerifiedAt: true, followers: { where: { followerId: user.id }, select: { followerId: true } } } }, votes: { where: { userId: user.id }, select: { voteType: true } }, bookmarks: { where: { userId: user.id }, select: { id: true } } },
    });

    await tx.userActivity.create({
      data: {
        userId: user.id,
        action: "PUBLISHED",
        moduleType: "ADMISSION",
        entityId: newAdmission.id,
        entityTitle: newAdmission.department
          ? `${newAdmission.department} at ${newAdmission.university}`
          : newAdmission.university,
      },
    });

    await tx.user.update({
      where: { id: user.id },
      data: { admissionCount: { increment: 1 } },
    });

    return newAdmission;
  });

  await notifyFollowersOfActivity({
    actorId: user.id,
    type: "content-published",
    targetType: "Admission",
    targetId: admission.id,
    // Level is deliberately omitted: "MS / MSc by Research admission" reads
    // badly in an inbox, so the title stays a generic "admission notification".
    title: `${user.email?.split("@")[0] || "Someone"} posted a new admission notification`,
    body: `${department ? `${department} at ` : ""}${university} - ${isRolling ? "Rolling applications" : `Apply by ${deadline?.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}`}`,
  });

  // Purge the cached admission pages: publish must be visible at once, not after the TTL.
  revalidateContent("ADMISSION", user.id);

  return { success: true, data: admission };
}

export async function updateAdmission(
  formData: FormData,
  admissionId: string,
) {
  // Frozen owners may edit (to correct content before appealing).
  const user = await requireCurrentUser("Log in to edit this admission.");
  const writeLimit = await enforceRateLimit({ namespace: "admission:edit", key: user.id, limit: 20, window: "10 m" });
  if (!writeLimit.allowed) return { success: false as const, error: writeLimit.error };

  const university = readFormValue(formData, "university");
  const department = readOptionalShortText(
    formData,
    "department",
    MAX_ADMISSION_DEPARTMENT,
    "Department",
  );
  const location = readOptionalShortText(
    formData,
    "location",
    MAX_ADMISSION_LOCATION,
    "Location",
  );
  const level = parseAdmissionLevel(readFormValue(formData, "level"));
  const isRolling = formData.get("isRolling") === "on";
  const deadline = readAdmissionDeadline(formData, isRolling);
  const description = readFormValue(formData, "description");
  assertRichTextWithinLimit(description, MAX_ADMISSION_DESCRIPTION, "Description");
  const notificationLink = readFormValue(formData, "notificationLink");
  const applyLink = readFormValue(formData, "applyLink");
  const coverImageUrl = formData.get("coverImageUrl") as string | null;
  let safeNotificationLink: string | null;
  let safeApplyLink: string | null;
  try {
    safeNotificationLink = validateExternalUrl(notificationLink, "Notification link");
    safeApplyLink = validateExternalUrl(applyLink, "Apply link", undefined, true);
  } catch (err) {
    return { success: false, message: err instanceof Error ? err.message : "Invalid URL." };
  }

  if (!notificationLink || !applyLink) {
    throw new Error("Notification and Apply links are required.");
  }

  const admission = await prisma.admission.findUnique({
    where: { id: admissionId },
    select: { authorId: true, imageUrl: true, description: true },
  });

  if (!admission) {
    throw new Error("Admission not found.");
  }
  if (!(await isAuthorizedOrAdmin(admission.authorId, user.id))) {
    throw new Error("Not authorized to edit this admission.");
  }

  // Promote the draft cover image to published before updating.
  const promoted = await promoteContentImages({
    coverKind: "admission-cover",
    inlineKind: "admission-inline",
    imageUrl: coverImageUrl || undefined,
    html: description,
    userId: user.id,
  });
  if (!promoted.ok) {
    return { success: false, error: promoted.error, message: promoted.error };
  }
  const { coverUrl, publishedHtml } = promoted;

  // Work out which images this edit removes. Every path comes from the
  // admission's OWN stored content (or its own stored cover), never from the
  // submitted form.
  const removedPaths = findRemovedImagePaths(admission.description, publishedHtml);
  const oldCoverPath = extractCoverImagePath(admission.imageUrl);
  const newCoverPath = extractCoverImagePath(coverUrl);
  if (oldCoverPath && oldCoverPath !== newCoverPath) {
    removedPaths.push(oldCoverPath);
  }

  const updatedAdmission = await prisma.admission.update({
    where: { id: admissionId },
    data: {
      university,
      department,
      location,
      level,
      deadline,
      isRolling,
      description: publishedHtml,
      imageUrl: coverUrl,
      notificationLink: safeNotificationLink,
      applyLink: safeApplyLink,
      editedAt: new Date(),
    },
  });

  // Persist the edit FIRST, then collect the images the edit replaced.
  if (removedPaths.length > 0) {
    await deleteContentImagePaths(removedPaths);
  }

  // Purge the cached admission pages: edit must be visible at once, not after the TTL.
  revalidateContent("ADMISSION", admission.authorId);

  return { success: true, data: updatedAdmission };
}

export async function deleteAdmission(admissionId: string) {
  // Frozen owners may delete own content (read/edit/delete allowed, create blocked).
  const user = await requireCurrentUser("Log in to delete this admission.");
  const writeLimit = await enforceRateLimit({ namespace: "admission:delete", key: user.id, limit: 20, window: "10 m" });
  if (!writeLimit.allowed) return { success: false as const, error: writeLimit.error };

  const admission = await prisma.admission.findUnique({
    where: { id: admissionId },
    select: { authorId: true, totalVotes: true, totalComments: true },
  });

  if (!admission) {
    throw new Error("Admission not found.");
  }
  const deletedByType = await resolvePostDeletePermission(
    user.id,
    admission.authorId,
  );

  await prisma.$transaction(async (tx) => {
    await tx.admission.update({
      where: { id: admissionId },
      data: { isDeleted: true, deletedByType, deletedById: user.id },
    });

     await tx.user.update({
       where: { id: admission.authorId },
       data: { admissionCount: { decrement: 1 } },
     });

     if (admission.totalVotes !== 0) {
      await tx.user.update({
        where: { id: admission.authorId },
        data: { reputation: { decrement: admission.totalVotes } },
      });
    }

    // Hide this content's activity so a deleted admission stops appearing in
    // anyone's activity feed at once (not after the cache TTL).
    await hideContentActivity(tx, "ADMISSION", admissionId)

    // Delete every notification pointing at this admission and its comments.
    await deleteAllNotificationsForContent(tx, "ADMISSION", admissionId)
  });

  // Purge the cached admission pages: soft delete must be visible at once, not after the TTL.
  revalidateContent("ADMISSION", admission.authorId);

  // Purge every bookmarker's Bookmarks tab so a soft-deleted admission stops
  // inflating their bookmark count or showing a phantom "show more" arrow.
  await revalidateBookmarkersForDeletedContent("ADMISSION", admissionId);

  return { success: true, data: { deletedId: admissionId, isDeleted: true as const, deletedByType, totalComments: admission.totalComments } };
}
