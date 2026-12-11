import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const sendEmail = vi.hoisted(() => vi.fn());

vi.mock("resend", () => ({
  Resend: class {
    emails = { send: sendEmail };
  },
}));

import {
  sendEditorialRoleGrantedEmail,
  sendEditorialRoleRevokedEmail,
  sendReviewerInvitationEmail,
} from "@/lib/emails/publishing";

describe("publishing transactional emails", () => {
  const originalKey = process.env.RESEND_API_KEY;

  beforeEach(() => {
    sendEmail.mockReset();
    sendEmail.mockResolvedValue({ data: { id: "email-1" }, error: null });
    process.env.RESEND_API_KEY = "re_test_key";
  });

  afterEach(() => {
    if (originalKey === undefined) {
      delete process.env.RESEND_API_KEY;
    } else {
      process.env.RESEND_API_KEY = originalKey;
    }
  });

  it("skips cleanly when RESEND_API_KEY is unset", async () => {
    delete process.env.RESEND_API_KEY;

    const result = await sendReviewerInvitationEmail({
      to: "reviewer@uni.edu",
      venueName: "Optics Journal",
      manuscriptId: "ms-1",
      manuscriptTitle: "Adaptive Optics",
    });

    expect(result.success).toBe(false);
    expect(sendEmail).not.toHaveBeenCalled();
  });

  it("sends reviewer invitation emails linking to the manuscript review page without author identity", async () => {
    const result = await sendReviewerInvitationEmail({
      to: "reviewer@uni.edu",
      recipientName: "Dr Reviewer",
      venueName: "Optics Journal",
      manuscriptId: "ms-9",
      manuscriptTitle: "Adaptive <Mirrors>",
      abstractPreview: "We benchmark adaptive mirrors.",
    });

    expect(result.success).toBe(true);
    expect(sendEmail).toHaveBeenCalledWith(
      expect.objectContaining({
        to: ["reviewer@uni.edu"],
        subject: "Review request for Optics Journal: Adaptive <Mirrors>",
      }),
    );
    const html = sendEmail.mock.calls[0][0].html as string;
    expect(html).toContain("/workspace/editorial/manuscripts/ms-9");
    expect(html).toContain("Adaptive &lt;Mirrors&gt;");
  });

  it("sends editorial role grant and revoke emails", async () => {
    await sendEditorialRoleGrantedEmail({
      to: "editor@uni.edu",
      recipientName: "Dr Editor",
      venueName: "Optics Journal",
      roleLabel: "Associate Editor",
    });
    await sendEditorialRoleRevokedEmail({
      to: "editor@uni.edu",
      recipientName: "Dr Editor",
      venueName: "Optics Journal",
      roleLabel: "Associate Editor",
    });

    expect(sendEmail).toHaveBeenCalledTimes(2);
    expect(sendEmail.mock.calls[0][0].subject).toContain("Associate Editor");
    expect(sendEmail.mock.calls[1][0].html).toContain("revoked");
  });
});
