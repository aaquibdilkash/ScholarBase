"use client";

import dynamic from "next/dynamic";
import { useCallback, useEffect, useRef, useState } from "react";
import type { Editor as TiptapEditor } from "@tiptap/core";
import { useScholarSearch } from "@/hooks/useScholarSearch";
import { ScholarSuggestionDropdown } from "@/components/interactions/ScholarSuggestionDropdown";
import {
  renderMentionContent,
  type MentionUser,
} from "@/components/interactions/MentionComposer";
import { InfoTooltip } from "@/components/ui/InfoTooltip";
import { EditorLoadingSkeleton } from "@/components/ui/Skeleton";
import { FEED_CONTENT_TIP } from "@/constants/tooltips";
import { MAX_SOCIAL_POST_CONTENT } from "@/lib/constants";
import { RichContent } from "@/components/content/RichContent";
import { isEnterCommit } from "@/lib/keyboard";

const Editor = dynamic(
  () => import("@/components/ui/Editor").then((module) => module.Editor),
  {
    ssr: false,
    loading: () => <EditorLoadingSkeleton />,
  },
);

export function FeedPostEditor({
  value,
  onChange,
  mentionedUsers,
  onMentionedUsersChange,
}: {
  value: string;
  onChange: (value: string) => void;
  mentionedUsers: MentionUser[];
  onMentionedUsersChange: (users: MentionUser[]) => void;
}) {
  const editorRef = useRef<TiptapEditor | null>(null);
  const [term, setTerm] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);
  const [dismissedTerm, setDismissedTerm] = useState<string | null>(null);
  const { results: suggestions, isSearching } = useScholarSearch(term, 5);
  const visibleSuggestions = dismissedTerm === term ? [] : suggestions;

  const syncMentionTerm = useCallback((editor: TiptapEditor) => {
    editorRef.current = editor;
    const { $from } = editor.state.selection;
    const textBeforeCursor = $from.parent.textContent.slice(0, $from.parentOffset);
    const match = textBeforeCursor.match(/(^|\s)@([a-z0-9_]{1,})$/i);
    setTerm(match?.[2] ?? "");
  }, []);

  useEffect(() => {
    setActiveIndex((current) =>
      current < visibleSuggestions.length ? current : 0,
    );
  }, [visibleSuggestions.length]);

  const insertSuggestion = (user: (typeof suggestions)[number]) => {
    const editor = editorRef.current;
    if (!editor) return;

    const { $from } = editor.state.selection;
    const textBeforeCursor = $from.parent.textContent.slice(0, $from.parentOffset);
    const match = textBeforeCursor.match(/(^|\s)@([a-z0-9_]{1,})$/i);
    if (!match) return;

    const from = $from.start() + (match.index ?? 0) + match[1].length;
    editor
      .chain()
      .focus()
      .insertContentAt(
        { from, to: editor.state.selection.from },
        `@${user.handle || user.name || "scholar"} `,
      )
      .run();

    if (!mentionedUsers.some((mention) => mention.id === user.id)) {
      onMentionedUsersChange([
        ...mentionedUsers,
        { id: user.id, handle: user.handle ?? null },
      ]);
    }
    setActiveIndex(0);
  };

  const handleKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (
      !(event.target instanceof HTMLElement) ||
      !event.target.closest(".tiptap")
    ) {
      return;
    }
    if (!visibleSuggestions.length) return;
    if (event.key === "ArrowDown") {
      event.preventDefault();
      setActiveIndex((current) => (current + 1) % visibleSuggestions.length);
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setActiveIndex(
        (current) =>
          (current - 1 + visibleSuggestions.length) % visibleSuggestions.length,
      );
    } else if (isEnterCommit(event)) {
      const selected = visibleSuggestions[activeIndex];
      if (!selected) return;
      event.preventDefault();
      insertSuggestion(selected);
    } else if (event.key === "Escape") {
      event.preventDefault();
      setDismissedTerm(term);
    }
  };

  return (
    <div className="relative min-w-0" onKeyDown={handleKeyDown}>
      <div className="mb-1 flex items-center gap-1.5">
        <span className="text-xs font-medium text-slate-600 dark:text-slate-400">
          Post Content
        </span>
        <InfoTooltip message={FEED_CONTENT_TIP} />
      </div>
      <Editor
        value={value}
        onChange={onChange}
        maxLength={MAX_SOCIAL_POST_CONTENT}
        onEditorUpdate={syncMentionTerm}
      />
      <ScholarSuggestionDropdown
        suggestions={visibleSuggestions}
        activeIndex={activeIndex}
        loading={isSearching && visibleSuggestions.length === 0}
        onSelect={insertSuggestion}
      />
      <div className="mt-2 wrap-anywhere rounded-xl border border-dashed border-slate-200 bg-white/70 p-3 text-sm leading-relaxed text-slate-800 dark:border-slate-800 dark:bg-slate-950/60 dark:text-slate-300">
        {value.trim() ? (
          <RichContent content={value} mentions={mentionedUsers} compact />
        ) : (
          <div className="whitespace-pre-wrap">
            {renderMentionContent(
              "What are you researching today? Type @ to mention a scholar",
              mentionedUsers,
            )}
          </div>
        )}
      </div>
    </div>
  );
}
