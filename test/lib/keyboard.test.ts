/**
 * An Enter keypress that confirms an IME candidate is not a submit.
 *
 * Before these guards, typing 日本語 in a composer and pressing Enter to accept
 * the candidate sent the half-converted draft instead of the finished word.
 * These tests pin the composition cases so a future refactor cannot drop them.
 */
import { describe, expect, it } from "vitest";
import type { KeyboardEvent } from "react";
import { isComposing, isEnterCommit } from "@/lib/keyboard";

function key(
  key: string,
  {
    shiftKey = false,
    isComposing: composing = false,
    keyCode,
  }: { shiftKey?: boolean; isComposing?: boolean; keyCode?: number } = {},
): KeyboardEvent {
  return {
    key,
    shiftKey,
    keyCode: keyCode ?? (key === "Enter" ? 13 : 65),
    nativeEvent: { isComposing: composing },
  } as unknown as KeyboardEvent;
}

describe("isComposing", () => {
  it("reports an active composition", () => {
    expect(isComposing(key("Enter", { isComposing: true }))).toBe(true);
  });

  it("reports the legacy keyCode 229 signal", () => {
    expect(isComposing(key("Process", { keyCode: 229 }))).toBe(true);
  });

  it("is false for an ordinary keypress", () => {
    expect(isComposing(key("Enter"))).toBe(false);
  });
});

describe("isEnterCommit", () => {
  it("commits on a plain Enter", () => {
    expect(isEnterCommit(key("Enter"))).toBe(true);
  });

  it("does not commit while an IME candidate is being chosen", () => {
    expect(isEnterCommit(key("Enter", { isComposing: true }))).toBe(false);
  });

  it("does not commit on the legacy composition keyCode", () => {
    expect(isEnterCommit(key("Enter", { keyCode: 229 }))).toBe(false);
  });

  it("leaves Shift+Enter for a newline", () => {
    expect(isEnterCommit(key("Enter", { shiftKey: true }))).toBe(false);
  });

  it("ignores other keys", () => {
    expect(isEnterCommit(key("a"))).toBe(false);
    expect(isEnterCommit(key(","))).toBe(false);
  });
});
