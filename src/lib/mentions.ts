/**
 * Mention linkification for stored content.
 *
 * Posts keep their `mentions` as JSON next to the HTML body, so the body itself
 * only contains plain `@handle` text. These helpers turn a known handle back
 * into a link to its scholar profile without touching unknown handles, existing
 * anchors, or code blocks.
 */
import { replaceHtmlText } from "@/lib/html";

export type MentionRef = { id: string; handle: string | null };

const MENTION_PATTERN = /(^|[\s(])@([a-z0-9_]+)/gi;

export function buildMentionMap(
  mentions: readonly MentionRef[] | null | undefined,
): Map<string, string> {
  const map = new Map<string, string>();
  for (const mention of mentions ?? []) {
    if (mention?.handle && mention.id) {
      map.set(mention.handle.toLowerCase(), mention.id);
    }
  }
  return map;
}

function replaceMentions(
  text: string,
  map: Map<string, string>,
  render: (handle: string, id: string) => string,
): string {
  return text.replace(
    MENTION_PATTERN,
    (match, prefix: string, handle: string) => {
      const id = map.get(handle.toLowerCase());
      return id ? `${prefix}${render(handle, id)}` : match;
    },
  );
}

export function linkifyMentionsInHtml(
  html: string,
  mentions: readonly MentionRef[] | null | undefined,
): string {
  const map = buildMentionMap(mentions);
  if (!map.size || !html) return html;

  // Only text nodes are rewritten: mentions inside attributes, existing links,
  // or code blocks are left alone.
  return replaceHtmlText(html, (text) =>
    replaceMentions(
      text,
      map,
      (handle, id) =>
        `<a href="/scholars/${encodeURIComponent(id)}" data-mention-link="true" class="font-semibold text-blue-600 hover:underline dark:text-blue-400 dark:hover:text-blue-300">@${handle}</a>`,
    ),
  );
}

/**
 * Markdown variant for legacy plain-text bodies. Code spans and fenced blocks
 * are left untouched, and the mention becomes a normal markdown link so
 * ReactMarkdown keeps it clickable and styled by prose.
 */
export function linkifyMentionsInMarkdown(
  markdown: string,
  mentions: readonly MentionRef[] | null | undefined,
): string {
  const map = buildMentionMap(mentions);
  if (!map.size || !markdown) return markdown;

  return markdown
    .split(/(`[^`]*`|```[\s\S]*?```)/g)
    .map((segment, index) => {
      // Odd indexes are the captured code segments.
      if (index % 2 === 1) return segment;
      return replaceMentions(
        segment,
        map,
        (handle, id) => `[@${handle}](/scholars/${encodeURIComponent(id)})`,
      );
    })
    .join("");
}
