import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { getCurrentUser, isUserAdmin } from "@/lib/auth";
import prisma from "@/lib/db";
import { buildNoindexMetadata } from "@/lib/seo";
import { WorkspaceNav } from "@/components/workspace/WorkspaceNav";

/**
 * Signed-in publishing workspace.
 *
 * `noindex` covers every child route: submissions, review assignments, and
 * unpublished venue settings must never be crawled, even by accident.
 */
export const metadata: Metadata = buildNoindexMetadata("Workspace - ScholarBase");

export default async function WorkspaceLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  const [isAdmin, role, review] = await Promise.all([
    isUserAdmin(user.id),
    prisma.editorialRole.findFirst({ where: { userId: user.id }, select: { id: true } }),
    prisma.reviewTask.findFirst({ where: { reviewerId: user.id, isCompleted: false }, select: { id: true } }),
  ]);

  return (
    <div className="min-h-screen bg-background">
      <div className="mx-auto w-full max-w-7xl px-4 py-4 sm:px-6 sm:py-8">
        <WorkspaceNav isAdmin={isAdmin} hasEditorialAccess={isAdmin || Boolean(role) || Boolean(review)} />
        <div className="mt-6 sm:mt-8">{children}</div>
      </div>
    </div>
  );
}
