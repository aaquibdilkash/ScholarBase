import { RichContent } from "@/components/content/RichContent";
import type { MentionRef } from "@/lib/mentions";

export function PostContent({
  content,
  mentions,
}: {
  content: string;
  mentions?: readonly MentionRef[] | null;
}) {
  return (
    <RichContent
      content={content}
      mentions={mentions}
      className="text-base leading-relaxed sm:text-lg"
    />
  );
}
