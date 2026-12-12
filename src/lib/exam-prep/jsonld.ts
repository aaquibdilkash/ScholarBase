import { SITE_URL } from "@/constants/seo";
import { plainText, type JsonLdNode } from "@/lib/schema";

export interface QaPageInput {
  path: string;
  questionText: string;
  answerText: string;
  upvoteCount: number;
  answerCount: number;
  dateCreated?: Date | string | null;
  authorName?: string | null;
  suggestedAnswers?: Array<{
    text: string;
    upvoteCount: number;
    authorName?: string | null;
    dateCreated?: Date | string | null;
  }>;
}

const toAbsolute = (path: string): string =>
  path.startsWith("http") ? path : `${SITE_URL}${path.startsWith("/") ? "" : "/"}${path}`;

const toIso = (value?: Date | string | null): string | undefined => {
  if (!value) return undefined;
  const d = value instanceof Date ? value : new Date(value);
  return Number.isNaN(d.getTime()) ? undefined : d.toISOString();
};

/**
 * Google QAPage structured data for individual PYQ / practice question pages.
 */
export function buildQaPageJsonLd(input: QaPageInput): JsonLdNode {
  const url = toAbsolute(input.path);
  const name = plainText(input.questionText, 160) ?? "Exam Practice Question";
  const text = plainText(input.questionText, 1200) ?? name;
  const acceptedText = plainText(input.answerText, 1500);

  const suggested = (input.suggestedAnswers ?? [])
    .map((item) => {
      const clean = plainText(item.text, 800);
      if (!clean) return null;
      return {
        "@type": "Answer",
        text: clean,
        upvoteCount: Math.max(0, item.upvoteCount),
        ...(toIso(item.dateCreated) ? { dateCreated: toIso(item.dateCreated) } : {}),
        ...(item.authorName
          ? { author: { "@type": "Person", name: item.authorName } }
          : {}),
      };
    })
    .filter((entry): entry is NonNullable<typeof entry> => entry !== null);

  return {
    "@context": "https://schema.org",
    "@type": "QAPage",
    "@id": `${url}#qa`,
    url,
    mainEntity: {
      "@type": "Question",
      name,
      text,
      answerCount: Math.max(1, input.answerCount),
      upvoteCount: Math.max(0, input.upvoteCount),
      ...(toIso(input.dateCreated) ? { dateCreated: toIso(input.dateCreated) } : {}),
      ...(input.authorName
        ? { author: { "@type": "Person", name: input.authorName } }
        : {}),
      ...(acceptedText
        ? {
            acceptedAnswer: {
              "@type": "Answer",
              text: acceptedText,
              upvoteCount: Math.max(0, input.upvoteCount),
              url,
            },
          }
        : {}),
      ...(suggested.length > 0 ? { suggestedAnswer: suggested } : {}),
    },
  };
}
