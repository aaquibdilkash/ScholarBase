import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, Lock, Sparkles } from "lucide-react";
import { SynthDashboard, type DashboardProjectCard } from "@/components/synth/SynthDashboard";
import prisma from "@/lib/db";
import { buildNoindexMetadata } from "@/lib/seo";
import { DAILY_FREE_EXTRACTION_LIMIT } from "@/lib/synth/constants";
import { getUtcDateKey } from "@/lib/synth/extractor";
import { createClient } from "@/utils/supabase/server";

export const dynamic = "force-dynamic";

export const metadata: Metadata = buildNoindexMetadata("ScholarSynth Workspace | ScholarBase");

export default async function SynthDashboardPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return (
      <main className="mx-auto w-full max-w-3xl px-4 py-12">
        <div className="space-y-4 rounded-3xl border border-slate-200 bg-white/90 p-7 text-center shadow-sm dark:border-slate-800 dark:bg-slate-900/90">
          <div className="mx-auto inline-flex rounded-2xl bg-sky-500/10 p-3 text-sky-600">
            <Lock className="h-7 w-7" />
          </div>
          <h1 className="text-2xl font-bold text-slate-950 dark:text-white">
            Sign in to Save ScholarSynth Projects
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-300">
            Create unlimited PRISMA 2020 review workspaces, screen papers with co-authors, and extract verified literature matrices—100% free.
          </p>
          <div className="flex flex-wrap justify-center gap-3 pt-2">
            <Link
              href="/login?next=/synth"
              className="inline-flex items-center gap-2 rounded-2xl bg-slate-900 px-5 py-2.5 text-sm font-semibold text-white hover:bg-slate-800 dark:bg-sky-600"
            >
              Sign In to Continue
              <ArrowRight className="h-4 w-4" />
            </Link>
            <Link
              href="/literature-review"
              className="inline-flex items-center gap-2 rounded-2xl border border-slate-300 bg-white px-5 py-2.5 text-sm font-semibold text-slate-800 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            >
              <Sparkles className="h-4 w-4 text-emerald-600" />
              Use Free .RIS Tagger &amp; Query Tool
            </Link>
          </div>
        </div>
      </main>
    );
  }

  const dateKey = getUtcDateKey();
  const [owned, shared, usage] = await Promise.all([
    prisma.reviewProject.findMany({
      where: { userId: user.id },
      include: { _count: { select: { papers: true, collaborators: true } } },
      orderBy: { updatedAt: "desc" },
    }),
    prisma.reviewCollaborator.findMany({
      where: { userId: user.id },
      include: {
        project: {
          include: { _count: { select: { papers: true, collaborators: true } } },
        },
      },
      orderBy: { createdAt: "desc" },
    }),
    prisma.synthUsage.findUnique({
      where: { userId_dateKey: { userId: user.id, dateKey } },
      select: { extractionsCount: true },
    }),
  ]);

  const cards: DashboardProjectCard[] = [
    ...owned.map((p) => ({
      ...p,
      role: "OWNER" as const,
    })),
    ...shared.map((s) => ({
      ...s.project,
      role: s.role,
    })),
  ];

  return (
    <main className="mx-auto w-full max-w-7xl px-3 py-6 sm:px-6 sm:py-8">
      <SynthDashboard
        projects={cards}
        dailyUsage={usage?.extractionsCount ?? 0}
        dailyLimit={DAILY_FREE_EXTRACTION_LIMIT}
      />
    </main>
  );
}
