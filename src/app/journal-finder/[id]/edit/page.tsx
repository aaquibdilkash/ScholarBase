import type { Metadata } from "next";
import { buildNoindexMetadata } from "@/lib/seo";

export const metadata: Metadata = buildNoindexMetadata(
  "Edit Journal - ScholarBase",
);
import prisma from "@/lib/db";
import { notFound } from "next/navigation";
import { requireCurrentUser } from "@/lib/auth";
import JournalForm from "@/components/journals/JournalForm";
import CreateOrEditPageShell from "@/components/layout/CreateOrEditPageShell";
import { EDIT_PAGE_TEXT } from "@/constants/seo";

export default async function EditJournalPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const user = await requireCurrentUser(
    "You must be logged in to edit this journal.",
  );

  // Fetch only the raw field data required to populate the form inputs
  const journal = await prisma.journal.findUnique({
    where: { id },
    select: {
      id: true,
      title: true,
      issn: true,
      printIssn: true,
      electronicIssn: true,
      impactFactor: true,
      scopusQuartile: true,
      abdcRanking: true,
      wosIndex: true,
      wosQuartile: true,
      sjrQuartile: true,
      sjrScore: true,
      citeScore: true,
      publisher: true,
      website: true,
      about: true,
      subjectArea: true,
      frequency: true,
      openAccess: true,
      authorId: true,
      isAnonymous: true,
    },
  });

  if (!journal) {
    notFound();
  }

  // Security Guard: Ensure the current user owns this journal
  if (journal.authorId !== user.id) {
    throw new Error("You are not authorized to edit this journal.");
  }

  return (
    <CreateOrEditPageShell
      title={EDIT_PAGE_TEXT.journals.title}
      description={EDIT_PAGE_TEXT.journals.description}
      backHref={`/journal-finder/${journal.id}`}
      backLabel="Cancel and Back to Journal"
    >
      <JournalForm
        mode="edit"
        journalId={journal.id}
        initialValues={{
          title: journal.title,
          issn: journal.issn ?? "",
          printIssn: journal.printIssn ?? "",
          electronicIssn: journal.electronicIssn ?? "",
          impactFactor: journal.impactFactor?.toString() ?? "",
          scopusQuartile: journal.scopusQuartile ?? "NONE",
          abdcRanking: journal.abdcRanking ?? "NONE",
          wosIndex: journal.wosIndex ?? "NONE",
          wosQuartile: journal.wosQuartile ?? "NONE",
          sjrQuartile: journal.sjrQuartile ?? "NONE",
          sjrScore: journal.sjrScore?.toString() ?? "",
          citeScore: journal.citeScore?.toString() ?? "",
          publisher: journal.publisher ?? "",
          website: journal.website ?? "",
          about: journal.about ?? "",
          subjectArea: journal.subjectArea ?? "",
          frequency: journal.frequency ?? "",
          openAccess: journal.openAccess ?? "UNKNOWN",
          isAnonymous: journal.isAnonymous,
        }}
      />
    </CreateOrEditPageShell>
  );
}
