import type { Metadata } from "next";
import CreateOrEditPageShell from "@/components/layout/CreateOrEditPageShell";
import { SynthCreateForm } from "@/components/synth/SynthCreateForm";
import prisma from "@/lib/db";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "New Review Project — Scholar Synth",
  description:
    "Create a new PRISMA 2020 systematic literature review workspace on ScholarBase.",
  robots: { index: false, follow: false },
};

export default async function AddSynthReviewPage({
  searchParams,
}: {
  searchParams?: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = searchParams ? await searchParams : {};
  const rawJournalId =
    typeof params.journalId === "string" ? params.journalId.trim() : "";

  const initialJournal = rawJournalId
    ? await prisma.journal.findFirst({
        where: { id: rawJournalId, isDeleted: false },
        select: { id: true, title: true },
      })
    : null;

  return (
    <CreateOrEditPageShell
      title="New Review Project"
      description="Set up your PRISMA 2020 protocol, query framework, and extraction matrix template."
      backHref="/synth"
      backLabel="Back to Scholar Synth"
      maxWidth="lg"
    >
      <SynthCreateForm initialJournal={initialJournal} />
    </CreateOrEditPageShell>
  );
}
