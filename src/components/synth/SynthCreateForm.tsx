"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { X } from "lucide-react";
import {
  createReviewProjectAction,
  importPapersToProjectAction,
} from "@/app/actions/synth";
import { useAuthModal } from "@/components/interactions/AuthModal";
import { FieldLabel } from "@/components/ui/FieldLabel";
import { FormCancelButton } from "@/components/ui/FormCancelButton";
import { Select } from "@/components/ui/Select";
import { SubmitBtnWithAuth } from "@/components/ui/SubmitBtnWithAuth";
import { TextField } from "@/components/ui/TextField";
import { useToast } from "@/components/ui/Toast";
import { useUser } from "@/hooks/useUser";
import {
  EXTRACTION_PRESETS,
  MAX_SYNTH_PROJECT_TITLE,
  MAX_SYNTH_RESEARCH_QUESTION,
} from "@/lib/synth/constants";
import { toImportCandidatePayload } from "@/lib/synth/paper-seo";
import type { PaperCandidate, SynthFramework } from "@/lib/synth/types";

export const QUEUED_CANDIDATE_SESSION_KEY = "scholarsynth_queued_candidate";

export function SynthCreateForm({
  initialJournal = null,
}: {
  initialJournal?: { id: string; title: string } | null;
}) {
  const router = useRouter();
  const { toast } = useToast();
  const { user } = useUser();
  const { openAuthModal } = useAuthModal();

  const [creating, setCreating] = useState(false);
  const [title, setTitle] = useState(
    initialJournal
      ? `Literature Review — ${initialJournal.title}`.slice(
          0,
          MAX_SYNTH_PROJECT_TITLE,
        )
      : "",
  );
  const [researchQuestion, setResearchQuestion] = useState("");
  const [framework, setFramework] = useState<SynthFramework>("PICO");
  const [presetKey, setPresetKey] = useState("empirical_quant");
  const [isBlindScreening, setIsBlindScreening] = useState(false);
  const [inclusionRaw, setInclusionRaw] = useState(
    "Peer-reviewed empirical studies in English\nPublished between 2018 and 2026",
  );
  const [exclusionRaw, setExclusionRaw] = useState(
    "Conference abstracts, editorials, or book reviews\nNo verifiable dataset or methodology",
  );
  const [queuedCandidate, setQueuedCandidate] = useState<PaperCandidate | null>(
    null,
  );

  useEffect(() => {
    try {
      const raw = window.sessionStorage.getItem(QUEUED_CANDIDATE_SESSION_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw) as PaperCandidate;
      if (parsed?.title) {
        setQueuedCandidate(parsed);
        setTitle((prev) =>
          prev.trim()
            ? prev
            : `Review: ${parsed.title}`.slice(0, MAX_SYNTH_PROJECT_TITLE),
        );
      }
    } catch {
      // ignore storage errors
    }
  }, []);

  const clearQueuedCandidate = () => {
    setQueuedCandidate(null);
    try {
      window.sessionStorage.removeItem(QUEUED_CANDIDATE_SESSION_KEY);
    } catch {
      // ignore
    }
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      openAuthModal("/synth/add");
      return;
    }
    if (!title.trim()) {
      toast("Enter a project title.", "error");
      return;
    }
    setCreating(true);
    try {
      const res = await createReviewProjectAction({
        title: title.trim(),
        researchQuestion: researchQuestion.trim() || undefined,
        framework,
        presetKey,
        isBlindScreening,
        inclusionCriteria: inclusionRaw
          .split("\n")
          .map((s) => s.trim())
          .filter(Boolean),
        exclusionCriteria: exclusionRaw
          .split("\n")
          .map((s) => s.trim())
          .filter(Boolean),
      });

      if (!res.success) {
        toast(res.error, "error");
        return;
      }

      if (queuedCandidate) {
        const importRes = await importPapersToProjectAction({
          projectId: res.data.id,
          sourceDatabase: "OPENALEX",
          addedVia: "SEARCH",
          queryString: queuedCandidate.title,
          totalHits: 1,
          candidates: [toImportCandidatePayload(queuedCandidate)],
        });
        clearQueuedCandidate();
        if (!importRes.success) {
          toast(
            `Workspace created, but importing "${queuedCandidate.title}" failed: ${importRes.error}`,
            "error",
          );
        }
      }

      router.push(`/synth/${res.data.id}`);
    } finally {
      setCreating(false);
    }
  };

  return (
    <form
      onSubmit={handleCreate}
      className="sb-surface-strong flex flex-col gap-5 p-5 sm:p-6"
    >
      {queuedCandidate && (
        <div className="flex items-center justify-between gap-2 rounded-2xl border border-emerald-500/30 bg-emerald-500/10 px-3.5 py-2.5 text-xs sm:text-sm">
          <span className="font-medium text-emerald-800 dark:text-emerald-200">
            Paper queued for automatic import:{" "}
            <strong className="font-bold">{queuedCandidate.title}</strong>
          </span>
          <button
            type="button"
            onClick={clearQueuedCandidate}
            aria-label="Remove queued paper"
            className="shrink-0 rounded-md p-1 text-emerald-700 hover:bg-emerald-500/20 dark:text-emerald-300"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <TextField
          id="synth-project-title"
          name="title"
          label="Review Title"
          tip="A concise working title for your PRISMA 2020 systematic review or thesis chapter."
          maxLength={MAX_SYNTH_PROJECT_TITLE}
          value={title}
          onValueChange={setTitle}
          placeholder="e.g., ESG Disclosure and Cost of Capital in Emerging Markets"
          required
        />

        <div className="min-w-0">
          <FieldLabel
            htmlFor="synth-preset"
            tip="Pre-populates your extraction matrix columns. You can add or edit columns anytime."
          >
            Matrix Template
          </FieldLabel>
          <Select
            id="synth-preset"
            value={presetKey}
            onChange={(e) => setPresetKey(e.target.value)}
            containerClassName="min-w-0 w-full"
          >
            {Object.entries(EXTRACTION_PRESETS).map(([key, preset]) => (
              <option key={key} value={key}>
                {preset.label} — {preset.description}
              </option>
            ))}
          </Select>
        </div>
      </div>

      <TextField
        id="synth-rq"
        name="researchQuestion"
        as="textarea"
        rows={2}
        label="Research Question"
        optional
        tip="Guides your Boolean search blocks and cross-paper Contradiction & Gap synthesis."
        maxLength={MAX_SYNTH_RESEARCH_QUESTION}
        value={researchQuestion}
        onValueChange={setResearchQuestion}
        placeholder="How does mandatory ESG reporting affect firm cost of equity across ABDC A*/A studies?"
      />

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <div>
          <FieldLabel htmlFor="synth-inc" optional>
            Inclusion Criteria (one per line)
          </FieldLabel>
          <textarea
            id="synth-inc"
            rows={3}
            value={inclusionRaw}
            onChange={(e) => setInclusionRaw(e.target.value)}
            className="sb-textarea text-sm"
          />
        </div>
        <div>
          <FieldLabel htmlFor="synth-exc" optional>
            Exclusion Criteria (one per line)
          </FieldLabel>
          <textarea
            id="synth-exc"
            rows={3}
            value={exclusionRaw}
            onChange={(e) => setExclusionRaw(e.target.value)}
            className="sb-textarea text-sm"
          />
        </div>
      </div>

      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex min-w-0 max-sm:w-full items-center gap-2">
          <span className="shrink-0 whitespace-nowrap text-sm font-semibold text-slate-800 dark:text-slate-100">
            Query Framework:
          </span>
          <div className="flex min-w-0 flex-1 items-center gap-1.5 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            {(["PICO", "SPIDER", "PCC", "CUSTOM"] as SynthFramework[]).map(
              (fw) => (
                <button
                  key={fw}
                  type="button"
                  onClick={() => setFramework(fw)}
                  className={`shrink-0 whitespace-nowrap rounded-full px-3 py-1 text-xs font-semibold transition-colors sm:text-sm ${
                    framework === fw
                      ? "bg-slate-950 text-white shadow-sm dark:bg-slate-100 dark:text-slate-950"
                      : "bg-slate-100 text-slate-600 hover:text-slate-900 dark:bg-slate-800 dark:text-slate-300 dark:hover:text-white"
                  }`}
                >
                  {fw}
                </button>
              ),
            )}
          </div>
        </div>

        <label className="inline-flex cursor-pointer items-center gap-2 text-sm font-semibold text-slate-800 dark:text-slate-100">
          <input
            type="checkbox"
            checked={isBlindScreening}
            onChange={(e) => setIsBlindScreening(e.target.checked)}
            className="h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
          />
          Enable Blind Dual-Screening (Cohen&apos;s κ)
        </label>
      </div>

      <div className="mt-2 flex justify-end gap-3">
        <FormCancelButton />
        <SubmitBtnWithAuth
          className="sb-button-accent"
          disabled={creating}
          loadingText="Creating..."
        >
          Create &amp; Open Workspace
        </SubmitBtnWithAuth>
      </div>
    </form>
  );
}
