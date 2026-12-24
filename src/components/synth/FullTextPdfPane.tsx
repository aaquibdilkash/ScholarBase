"use client";

import { useEffect, useRef, useState } from "react";
import { ExternalLink, FileText, UploadCloud, X } from "lucide-react";
import { SafeExternalLink } from "@/components/ui/SafeExternalLink";

/**
 * Privacy-first in-browser PDF viewer for Stage 2 Full-Text screening.
 * Local library PDFs render via a temporary Blob object URL — 0 bytes touch
 * the server. Cleans up object URLs on paper change or unmount.
 */
export function FullTextPdfPane({
  paperId,
  paperTitle,
  oaPdfUrl,
  landingUrl,
}: {
  paperId: string;
  paperTitle: string;
  oaPdfUrl: string | null;
  landingUrl: string | null;
}) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [localUrl, setLocalUrl] = useState<string | null>(null);
  const [localName, setLocalName] = useState<string | null>(null);
  const [showRemote, setShowRemote] = useState(false);

  useEffect(() => {
    setShowRemote(false);
    setLocalName(null);
    setLocalUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return null;
    });
  }, [paperId]);

  useEffect(() => {
    return () => {
      if (localUrl) URL.revokeObjectURL(localUrl);
    };
  }, [localUrl]);

  const activeSrc = localUrl ?? (showRemote && oaPdfUrl ? oaPdfUrl : null);

  return (
    <div className="space-y-2.5 rounded-2xl border border-slate-200 bg-slate-50/70 p-3 dark:border-slate-800 dark:bg-slate-950/70">
      <input
        ref={inputRef}
        type="file"
        accept="application/pdf,.pdf"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.currentTarget.value = "";
          if (!file) return;
          const url = URL.createObjectURL(file);
          setLocalUrl((prev) => {
            if (prev) URL.revokeObjectURL(prev);
            return url;
          });
          setLocalName(file.name);
          setShowRemote(false);
        }}
      />

      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300">
          <FileText className="h-3.5 w-3.5 text-sky-600" />
          <span>Full-Text PDF Screening Viewer</span>
          {localName && (
            <span className="truncate font-normal normal-case text-emerald-700 dark:text-emerald-300">
              · {localName} (local only)
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => inputRef.current?.click()}
            className="inline-flex items-center gap-1 rounded-lg bg-slate-900 px-2.5 py-1 text-xs font-semibold text-white hover:bg-slate-800 dark:bg-sky-600 dark:hover:bg-sky-500"
          >
            <UploadCloud className="h-3.5 w-3.5" />
            {localUrl ? "Swap Local PDF" : "Open Local PDF"}
          </button>
          {oaPdfUrl && !localUrl && (
            <button
              type="button"
              onClick={() => setShowRemote((v) => !v)}
              className="inline-flex items-center gap-1 rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-2.5 py-1 text-xs font-semibold text-emerald-700 hover:bg-emerald-500/20 dark:text-emerald-300"
            >
              {showRemote ? "Hide OA Preview" : "Preview OA PDF"}
            </button>
          )}
          {(oaPdfUrl || landingUrl) && (
            <SafeExternalLink
              url={oaPdfUrl || landingUrl}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              New Tab <ExternalLink className="h-3 w-3" />
            </SafeExternalLink>
          )}
          {activeSrc && (
            <button
              type="button"
              onClick={() => {
                setShowRemote(false);
                setLocalName(null);
                setLocalUrl((prev) => {
                  if (prev) URL.revokeObjectURL(prev);
                  return null;
                });
              }}
              aria-label="Close PDF preview"
              className="rounded-lg p-1 text-slate-500 hover:bg-slate-200 dark:hover:bg-slate-800"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>

      {activeSrc ? (
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-slate-800">
          <iframe
            src={activeSrc}
            title={`PDF viewer for ${paperTitle}`}
            className="h-115 w-full sm:h-140"
          />
          {!localUrl && (
            <p className="border-t border-slate-200 bg-slate-50 px-3 py-1.5 text-[11px] text-slate-500 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400">
              If the publisher blocks inline framing, click <strong>New Tab</strong>, save the PDF, and drop it with <strong>Open Local PDF</strong> (0 bytes uploaded).
            </p>
          )}
        </div>
      ) : (
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Screen the full manuscript right here without leaving Scholar Synth. Local PDFs stay strictly inside your browser.
        </p>
      )}
    </div>
  );
}
