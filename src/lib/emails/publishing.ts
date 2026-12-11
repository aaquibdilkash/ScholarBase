import { Resend } from "resend";
import { requireEnv } from "@/lib/env";
import {
  renderScholarBaseCompactHeader,
  renderScholarBaseResponsiveStyles,
} from "@/lib/emails/brand";
import { getAppUrl } from "@/lib/emails/digest";

const FROM_ADDRESS = "ScholarBase <notifications@scholarbase.app>";

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function getResendIfConfigured(): Resend | null {
  const apiKey = process.env.RESEND_API_KEY?.trim();
  if (!apiKey) {
    if (process.env.NODE_ENV === "production") {
      requireEnv("RESEND_API_KEY");
    }
    return null;
  }
  return new Resend(apiKey);
}

async function sendPublishingEmail(params: {
  to: string;
  subject: string;
  subtitle: string;
  heading: string;
  paragraphs: string[];
  ctaLabel: string;
  ctaPath: string;
}): Promise<{ success: boolean }> {
  const resend = getResendIfConfigured();
  if (!resend) return { success: false };

  const targetUrl = `${getAppUrl()}${params.ctaPath}`;
  const html = `
    ${renderScholarBaseResponsiveStyles()}
    <div class="sb-email-shell" style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px; background-color: #f8fafc;">
      ${renderScholarBaseCompactHeader(escapeHtml(params.subtitle))}
      <div class="sb-email-panel" style="background-color: #ffffff; padding: 32px; border-radius: 8px; box-shadow: 0 1px 3px rgba(0,0,0,0.08); border-top: 4px solid #2563eb;">
        <h2 style="margin-top: 0; color: #0f172a; font-size: 20px; line-height: 1.35;">${escapeHtml(params.heading)}</h2>
        ${params.paragraphs
          .map(
            (text) =>
              `<p class="sb-email-copy" style="color: #475569; font-size: 15px; line-height: 1.6; margin: 0 0 14px 0;">${escapeHtml(text)}</p>`,
          )
          .join("")}
        <div style="text-align: center; margin: 28px 0 8px;">
          <a class="sb-email-button" href="${escapeHtml(targetUrl)}" style="background-color: #2563eb; color: #ffffff; padding: 12px 26px; text-decoration: none; border-radius: 6px; font-weight: 600; display: inline-block;">${escapeHtml(params.ctaLabel)}</a>
        </div>
      </div>
      <div class="sb-email-footer" style="text-align: center; margin-top: 20px;">
        <p style="color: #94a3b8; font-size: 12px; margin: 0;">ScholarBase Academic Publishing</p>
      </div>
    </div>
  `;

  try {
    const { error } = await resend.emails.send({
      from: FROM_ADDRESS,
      to: [params.to],
      subject: params.subject,
      html,
    });
    if (error) {
      console.error("[publishing-email] send failed:", error);
      return { success: false };
    }
    return { success: true };
  } catch (error) {
    console.error("[publishing-email] send error:", error);
    return { success: false };
  }
}

export async function sendEditorialRoleGrantedEmail(params: {
  to: string;
  recipientName?: string | null;
  venueName: string;
  roleLabel: string;
}) {
  const name = params.recipientName?.trim() || "Colleague";
  return sendPublishingEmail({
    to: params.to,
    subject: `Editorial role assigned: ${params.roleLabel} at ${params.venueName}`,
    subtitle: "Editorial Board Appointment",
    heading: `You were appointed ${params.roleLabel}`,
    paragraphs: [
      `Hello ${name},`,
      `You have been granted the ${params.roleLabel} role for ${params.venueName} on ScholarBase.`,
      "You can review incoming submissions, assign peer reviewers, and manage editorial workflows directly from your editorial workspace.",
    ],
    ctaLabel: "Open editorial workspace",
    ctaPath: "/workspace/editorial",
  });
}

export async function sendEditorialRoleRevokedEmail(params: {
  to: string;
  recipientName?: string | null;
  venueName: string;
  roleLabel: string;
}) {
  const name = params.recipientName?.trim() || "Colleague";
  return sendPublishingEmail({
    to: params.to,
    subject: `Editorial role updated for ${params.venueName}`,
    subtitle: "Editorial Board Update",
    heading: `Your ${params.roleLabel} role was revoked`,
    paragraphs: [
      `Hello ${name},`,
      `Your ${params.roleLabel} seat at ${params.venueName} has been removed by a platform administrator.`,
      "Any active peer-review assignments you hold independently remain accessible from your workspace.",
    ],
    ctaLabel: "Open workspace",
    ctaPath: "/workspace/editorial",
  });
}

/**
 * Reviewer invitation email. Author identities are intentionally omitted so
 * double-blind venues never leak author names over email before acceptance.
 */
export async function sendReviewerInvitationEmail(params: {
  to: string;
  recipientName?: string | null;
  venueName: string;
  manuscriptId: string;
  manuscriptTitle: string;
  abstractPreview?: string | null;
}) {
  const name = params.recipientName?.trim() || "Reviewer";
  const abstract = params.abstractPreview?.trim();
  const snippet = abstract
    ? `${abstract.slice(0, 320)}${abstract.length > 320 ? "…" : ""}`
    : null;

  return sendPublishingEmail({
    to: params.to,
    subject: `Review request for ${params.venueName}: ${params.manuscriptTitle}`,
    subtitle: "Peer Review Invitation",
    heading: `Review requested: ${params.manuscriptTitle}`,
    paragraphs: [
      `Hello ${name},`,
      `You have been invited to serve as an independent peer reviewer for ${params.venueName}.`,
      ...(snippet ? [`Abstract preview: ${snippet}`] : []),
      "Please accept or decline this invitation in your review workspace. The full manuscript PDF becomes available after you accept.",
    ],
    ctaLabel: "Respond to invitation",
    ctaPath: `/workspace/editorial/manuscripts/${params.manuscriptId}`,
  });
}
