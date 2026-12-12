"use client";

import { useActionState, useState } from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2, Loader2, Upload } from "lucide-react";

import {
  approveProofAction,
  submitCameraReadyAction,
  type ManuscriptActionResult,
} from "@/app/actions/manuscripts";
import { LocalDate } from "@/components/ui/LocalDate";
import { SubmitBtn } from "@/components/ui/SubmitBtn";
import { ActionResultMessage } from "@/components/workspace/ActionResultMessage";
import { uploadSignedManuscriptFile } from "@/lib/publishing/client-upload";
import {
  isPdfUpload,
  MANUSCRIPT_DOCX_MIME,
  MAX_MANUSCRIPT_BYTES,
  MAX_MANUSCRIPT_SOURCE_BYTES,
} from "@/lib/publishing/constants";

const EMPTY_PROOF: ManuscriptActionResult = { success: false, message: "" };

export function CameraReadyUploadPanel({
  manuscriptId,
  mode = "author",
  hasCameraReady = false,
  proofApprovedAt = null,
}: {
  manuscriptId: string;
  mode?: "author" | "editor";
  hasCameraReady?: boolean;
  proofApprovedAt?: Date | string | null;
}) {
  const router = useRouter();
  const [file, setFile] = useState<File | null>(null);
  const [sourceFile, setSourceFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [proofState, approveAction] = useActionState(approveProofAction, EMPTY_PROOF);

  async function submit() {
    if (!file || !sourceFile) return setMessage("Choose both the final PDF and the DOCX production source.");
    if (!isPdfUpload(file) || file.size <= 0 || file.size > MAX_MANUSCRIPT_BYTES) return setMessage("Choose a PDF smaller than 25 MB.");
    if (!sourceFile.name.toLowerCase().endsWith(".docx") || (sourceFile.type && sourceFile.type !== MANUSCRIPT_DOCX_MIME) || sourceFile.size <= 0 || sourceFile.size > MAX_MANUSCRIPT_SOURCE_BYTES) return setMessage("Choose a DOCX source smaller than 25 MB.");
    setBusy(true);
    setMessage("");
    try {
      const [pdfUpload, docxUpload] = await Promise.all([
        uploadSignedManuscriptFile(file, "PDF"),
        uploadSignedManuscriptFile(sourceFile, "DOCX"),
      ]);
      if (!pdfUpload.ok) return setMessage(pdfUpload.message);
      if (!docxUpload.ok) return setMessage(docxUpload.message);
      const formData = new FormData();
      formData.set("manuscriptId", manuscriptId);
      formData.set("filePath", pdfUpload.path);
      formData.set("fileName", file.name);
      formData.set("fileSize", String(file.size));
      formData.set("sha256", pdfUpload.sha256);
      formData.set("sourceDocxPath", docxUpload.path);
      formData.set("sourceDocxName", sourceFile.name);
      formData.set("sourceDocxSize", String(sourceFile.size));
      formData.set("sourceDocxSha256", docxUpload.sha256);
      const result = await submitCameraReadyAction({ success: false, message: "" }, formData);
      setMessage(result.message);
      if (result.success) {
        setFile(null);
        setSourceFile(null);
        router.refresh();
      }
    } catch {
      setMessage("The camera-ready upload failed. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="sb-card space-y-4">
      <div>
        <h2 className="text-base font-semibold text-slate-950 dark:text-slate-50">
          {mode === "editor" ? "Production & galley package" : "Production package"}
        </h2>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
          {mode === "editor"
            ? "Upload or replace the formatted non-anonymous galley PDF and DOCX source. Uploading resets proof approval so the author can confirm the final typeset."
            : "Upload the final non-anonymous PDF and its DOCX source. The reviewed submission remains preserved."}
        </p>
      </div>

      {proofApprovedAt ? (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-xs font-medium text-emerald-700 dark:text-emerald-300">
          <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>
            Final proof approved <LocalDate date={proofApprovedAt} />
          </span>
        </div>
      ) : hasCameraReady && mode === "author" ? (
        <form
          action={approveAction}
          className="rounded-xl border border-amber-300/70 bg-amber-50/70 p-3 dark:border-amber-500/30 dark:bg-amber-950/30"
        >
          <input type="hidden" name="manuscriptId" value={manuscriptId} />
          <p className="text-xs font-medium text-amber-900 dark:text-amber-200">
            Review the latest uploaded final PDF under Files and confirm when it is ready to publish.
          </p>
          <div className="mt-2.5 flex flex-wrap items-center gap-3">
            <SubmitBtn className="sb-button-primary text-xs" loadingText="Confirming…">
              Approve final proof
            </SubmitBtn>
            <ActionResultMessage state={proofState} />
          </div>
        </form>
      ) : null}

      <div className="grid gap-3 sm:grid-cols-2">
        <label className="text-sm font-medium">
          Final PDF
          <input
            type="file"
            accept="application/pdf,.pdf"
            onChange={(event) => setFile(event.target.files?.[0] ?? null)}
            disabled={busy}
            className="mt-1 block max-w-full text-sm"
          />
        </label>
        <label className="text-sm font-medium">
          DOCX source
          <input
            type="file"
            accept="application/vnd.openxmlformats-officedocument.wordprocessingml.document,.docx"
            onChange={(event) => setSourceFile(event.target.files?.[0] ?? null)}
            disabled={busy}
            className="mt-1 block max-w-full text-sm"
          />
        </label>
      </div>

      <button
        type="button"
        onClick={submit}
        disabled={busy}
        className="sb-button-primary inline-flex items-center gap-2"
      >
        {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />}
        {busy ? "Uploading…" : mode === "editor" ? "Upload galley package" : "Upload production package"}
      </button>
      {message ? <p role="status" className="text-sm text-slate-600 dark:text-slate-300">{message}</p> : null}
    </section>
  );
}
