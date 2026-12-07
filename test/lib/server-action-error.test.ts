import { describe, expect, it } from "vitest";

import { isStaleServerActionError } from "@/lib/server-action-error";

describe("isStaleServerActionError", () => {
  it("recognises the server's not-found response", () => {
    expect(
      isStaleServerActionError(
        new Error(
          'Server action "70da6a4395dd48faacd91f7068bb573f43fd6593" was not found on the server. Read more: https://nextjs.org/docs/messages/failed-to-find-server-action',
        ),
      ),
    ).toBe(true);
  });

  it("recognises the client manifest message", () => {
    expect(isStaleServerActionError(new Error("Failed to find Server Action"))).toBe(true);
  });

  it("ignores unrelated errors", () => {
    expect(isStaleServerActionError(new Error("Too many requests."))).toBe(false);
    expect(isStaleServerActionError(null)).toBe(false);
    expect(isStaleServerActionError(undefined)).toBe(false);
  });
});
