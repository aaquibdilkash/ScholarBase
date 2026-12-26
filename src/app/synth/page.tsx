import { getCurrentUser } from "@/lib/auth";
import type { Metadata } from "next";
import ListPageShell from "@/components/layout/ListPageShell";
import { FreeToolsSuite } from "@/components/synth/FreeToolsSuite";
import {
  SynthDashboard,
  type DashboardProjectCard,
} from "@/components/synth/SynthDashboard";
import {
  SynthHubTabs,
  type SynthHubTab,
} from "@/components/synth/SynthHubTabs";
import { SynthOverview } from "@/components/synth/SynthOverview";
import { SEO_PAGES } from "@/constants/seo";
import prisma from "@/lib/db";
import { buildMetadata } from "@/lib/seo";
import { getUtcDateKey } from "@/lib/synth/extractor";

export const dynamic = "force-dynamic";

export const metadata: Metadata = buildMetadata({
  title: SEO_PAGES.synth.title,
  description: SEO_PAGES.synth.description,
  path: SEO_PAGES.synth.path,
  section: SEO_PAGES.synth.section,
  keywords: [
    "PRISMA 2020 literature review tool",
    "ABDC journal filter OpenAlex",
    "Scopus Q1 literature matrix",
    "RIS BibTeX journal ranking tagger",
    "systematic literature review software free",
    "Scholar Synth",
  ],
});

export default async function SynthPage({
  searchParams,
}: {
  searchParams?: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = searchParams ? await searchParams : {};
  const rawJournalId =
    typeof params.journalId === "string" ? params.journalId.trim() : "";
  const rawTab = typeof params.tab === "string" ? params.tab.trim() : "";
  const activeTab: SynthHubTab =
    rawTab === "tagger"
      ? "tagger"
      : rawTab === "query" || rawTab === "tools" || (!rawTab && rawJournalId)
        ? "query"
        : rawTab === "about"
          ? "about"
          : "workspaces";

  const [user, initialJournal] = await Promise.all([
    getCurrentUser(),
    rawJournalId
      ? prisma.journal.findFirst({
          where: { id: rawJournalId, isDeleted: false },
          select: { id: true, title: true },
        })
      : Promise.resolve(null),
  ]);

  let cards: DashboardProjectCard[] = [];
  let dailyUsage = 0;

  if (user) {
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

    cards = [
      ...owned.map((p) => ({
        ...p,
        role: "OWNER" as const,
      })),
      ...shared.map((s) => ({
        ...s.project,
        role: s.role,
      })),
    ];
    dailyUsage = usage?.extractionsCount ?? 0;
  }

  const content =
    activeTab === "query" || activeTab === "tagger" ? (
      <div id="free-tools" className="scroll-mt-20">
        <FreeToolsSuite
          forcedTool={activeTab === "tagger" ? "tagger" : "boolean"}
          initialJournal={initialJournal}
          projects={cards
            .filter((c) => c.role !== "VIEWER")
            .map((c) => ({ id: c.id, title: c.title }))}
        />
      </div>
    ) : activeTab === "about" ? (
      <SynthOverview />
    ) : (
      <div id="synth-workspace-top" className="space-y-8">
        <SynthDashboard projects={cards} dailyUsage={dailyUsage} />
        {cards.length === 0 && <SynthOverview />}
      </div>
    );

  return (
    <ListPageShell
      title="Scholar Synth"
      description="Free PRISMA 2020 systematic literature review workspace with 7 live databases, local PDF parsing, Risk of Bias, Meta-Analysis, GRADE & Zenodo DOI."
      tabBar={<SynthHubTabs activeTab={activeTab} />}
      addHref={
        initialJournal
          ? `/synth/add?journalId=${encodeURIComponent(initialJournal.id)}`
          : "/synth/add"
      }
      addLabel="+ New Review"
      enableTrending={false}
      allHref="/synth"
      trending={null}
      all={content}
      className="max-w-6xl px-3 sm:px-6"
    />
  );
}
