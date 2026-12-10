import type { CallForPaperCategory } from "@prisma/client";

/** Every category, in the order the form and filters present them. */
export const CALL_FOR_PAPER_CATEGORIES = [
  { value: "CONFERENCE", label: "Conference" },
  { value: "BOOK_CHAPTER", label: "Book chapter" },
  { value: "JOURNAL", label: "Journal" },
  { value: "WORKSHOP", label: "Workshop" },
  { value: "SYMPOSIUM", label: "Symposium" },
] as const satisfies readonly { value: CallForPaperCategory; label: string }[];

const CATEGORY_LABELS: Record<CallForPaperCategory, string> = Object.fromEntries(
  CALL_FOR_PAPER_CATEGORIES.map((category) => [category.value, category.label]),
) as Record<CallForPaperCategory, string>;

export function getCallForPaperCategoryLabel(
  category: CallForPaperCategory | null | undefined,
): string {
  return category ? CATEGORY_LABELS[category] : "Call for papers";
}
