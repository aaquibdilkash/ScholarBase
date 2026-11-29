import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import {
  ConversationLoadingSkeleton,
  EditorLoadingSkeleton,
  LoginLoadingSkeleton,
  ShieldLoadingSkeleton,
} from "@/components/ui/Skeleton";

describe("loading skeletons", () => {
  it.each([
    ["Scholar Shield", ShieldLoadingSkeleton],
    ["conversation", ConversationLoadingSkeleton],
    ["editor", EditorLoadingSkeleton],
    ["sign in", LoginLoadingSkeleton],
  ])("renders an accessible animated placeholder for %s", (_name, Component) => {
    const html = renderToStaticMarkup(<Component />);

    expect(html).toContain('role="status"');
    expect(html).toContain("animate-pulse");
    expect(html).not.toMatch(/Loading\.\.\./);
  });
});
