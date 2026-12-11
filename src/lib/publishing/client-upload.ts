"use client";

import { createManuscriptUploadUrlAction } from "@/app/actions/manuscripts";
import { MANUSCRIPT_BUCKET, MANUSCRIPT_PDF_MIME } from "@/lib/publishing/constants";
import { createClient } from "@/utils/supabase/client";

/** Computes lowercase hex SHA-256 digest of a browser File. */
export async function sha256File(file: File): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", await file.arrayBuffer());
  return Array.from(new Uint8Array(digest))
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("");
}

export type SignedUploadResult =
  | { ok: true; path: string; sha256: string }
  | { ok: false; message: string };

/**
 * Mints a one-object signed ticket, hashes the file, and uploads it directly
 * to private Supabase storage so large manuscripts never traverse Next.js.
 */
export async function uploadSignedManuscriptFile(
  file: File,
  kind: "PDF" | "DOCX" = "PDF",
  onStage?: (stage: "hashing" | "uploading") => void,
): Promise<SignedUploadResult> {
  onStage?.("hashing");
  const sha256 = await sha256File(file);

  onStage?.("uploading");
  const ticket = await createManuscriptUploadUrlAction(kind);
  if (!ticket.success) {
    return { ok: false, message: ticket.message };
  }

  const body =
    kind === "PDF" && file.type !== MANUSCRIPT_PDF_MIME
      ? new Blob([file], { type: MANUSCRIPT_PDF_MIME })
      : file;

  const { error } = await createClient()
    .storage.from(MANUSCRIPT_BUCKET)
    .uploadToSignedUrl(ticket.data.path, ticket.data.token, body);

  if (error) {
    return {
      ok: false,
      message:
        kind === "PDF"
          ? "The PDF upload failed. Please try again."
          : "The DOCX source upload failed. Please try again.",
    };
  }

  return { ok: true, path: ticket.data.path, sha256 };
}
