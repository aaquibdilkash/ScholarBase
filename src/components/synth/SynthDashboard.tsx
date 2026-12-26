"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  BookOpenCheck,
  FolderPlus,
  Layers,
  ShieldCheck,
  Sparkles,
  Trash2,
  Users,
} from "lucide-react";
import { deleteReviewProjectAction } from "@/app/actions/synth";
import { ConfirmationModal } from "@/components/ui/ConfirmationModal";
import { useToast } from "@/components/ui/Toast";
import { readByokKey } from "@/lib/synth/byok";
import { ByokKeyDialog } from "./ByokKeyDialog";

export interface DashboardProjectCard {
  id: string;
  title: string;
  slug: string;
  researchQuestion: string | null;
  framework: string;
  isBlindScreening: boolean;
  recordsIdentified: number;
  screenedCount: number;
  includedCount: number;
  updatedAt: string | Date;
  role: "OWNER" | "ADJUDICATOR" | "REVIEWER" | "VIEWER";
  _count: { papers: number; collaborators: number };
}

export function SynthDashboard({
  projects,
  dailyUsage,
}: {
  projects: DashboardProjectCard[];
  dailyUsage: number;
}) {
  const router = useRouter();
  const { toast } = useToast();
  const [deleteTarget, setDeleteTarget] = useState<DashboardProjectCard | null>(
    null,
  );
  const [deleting, setDeleting] = useState(false);
  const [showByok, setShowByok] = useState(false);
  const [hasByok, setHasByok] = useState(false);

  useEffect(() => {
    setHasByok(Boolean(readByokKey()));
  }, []);

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      const res = await deleteReviewProjectAction(deleteTarget.id);
      if (!res.success) {
        toast(res.error, "error");
        return;
      }
      toast("Review project deleted.", "success");
      setDeleteTarget(null);
      router.refresh();
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Compact Quota / BYOK Bar (single primary + New Review sits in ListPageShell header) */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-slate-200/80 bg-white/80 px-4 py-2.5 dark:border-slate-800 dark:bg-slate-900/75">
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-300 sm:text-sm">
          <Sparkles className="h-3.5 w-3.5 text-sky-600" />
          {projects.length === 0
            ? "No review projects yet"
            : `${projects.length} Review Project${projects.length === 1 ? "" : "s"}`}
        </span>
        <button
          type="button"
          onClick={() => setShowByok(true)}
          title="Configure your BYOK AI key (Gemini, OpenAI, Anthropic, OpenRouter, Groq)"
          className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/10 px-2.5 py-1 text-xs font-semibold text-emerald-700 transition hover:bg-emerald-500/20 dark:text-emerald-300"
        >
          <ShieldCheck className="h-3.5 w-3.5" />
          AI Extractions Today: {dailyUsage}/15 · BYOK unlimited
          {hasByok && (
            <span className="rounded-full bg-emerald-600 px-1.5 py-0.5 text-[10px] leading-none text-white">
              Active
            </span>
          )}
        </button>
      </div>

      {/* Existing Projects Grid */}
      {projects.length > 0 ? (
        <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {projects.map((p) => (
            <div
              key={p.id}
              className="flex flex-col justify-between rounded-3xl border border-slate-200/80 bg-white/85 p-5 shadow-sm transition hover:border-sky-500/40 dark:border-slate-800 dark:bg-slate-900/80"
            >
              <div>
                <div className="mb-2 flex items-center justify-between gap-2">
                  <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-700 dark:bg-slate-800 dark:text-slate-300 sm:text-sm">
                    {p.framework} · {p.role}
                  </span>
                  {p.role === "OWNER" && (
                    <button
                      type="button"
                      onClick={() => setDeleteTarget(p)}
                      aria-label={`Delete ${p.title}`}
                      className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  )}
                </div>

                <Link href={`/synth/${p.id}`} className="group block" prefetch={false}>
                  <h3
                    title={p.title}
                    className="line-clamp-2 text-base font-bold text-slate-950 group-hover:text-sky-600 dark:text-white dark:group-hover:text-sky-400"
                  >
                    {p.title}
                  </h3>
                  {p.researchQuestion && (
                    <p className="mt-1.5 line-clamp-2 text-xs text-slate-600 dark:text-slate-400 sm:text-sm">
                      {p.researchQuestion}
                    </p>
                  )}
                </Link>
              </div>

              <div className="mt-4 space-y-3 border-t border-slate-100 pt-3 dark:border-slate-800">
                <div className="grid grid-cols-3 gap-2 text-center">
                  <div className="rounded-xl bg-slate-50 p-2 dark:bg-slate-950">
                    <div className="text-base font-bold text-slate-900 dark:text-white sm:text-lg">
                      {p._count.papers}
                    </div>
                    <div className="text-xs text-slate-500 sm:text-sm">Queued</div>
                  </div>
                  <div className="rounded-xl bg-emerald-50 p-2 dark:bg-emerald-950/40">
                    <div className="text-base font-bold text-emerald-700 dark:text-emerald-300 sm:text-lg">
                      {p.includedCount}
                    </div>
                    <div className="text-xs text-emerald-700/80 dark:text-emerald-300/80 sm:text-sm">
                      Included
                    </div>
                  </div>
                  <div className="rounded-xl bg-slate-50 p-2 dark:bg-slate-950">
                    <div className="flex items-center justify-center gap-1 text-base font-bold text-slate-900 dark:text-white sm:text-lg">
                      <Users className="h-3.5 w-3.5 text-slate-500" />
                      {p._count.collaborators + 1}
                    </div>
                    <div className="text-xs text-slate-500 sm:text-sm">
                      {p._count.collaborators + 1 === 1 ? "Reviewer" : "Reviewers"}
                    </div>
                  </div>
                </div>

                <Link
                  href={`/synth/${p.id}`}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-slate-900 px-3 py-2 text-xs font-semibold text-white hover:bg-slate-800 dark:bg-sky-600 dark:hover:bg-sky-500 sm:text-sm"
                  prefetch={false}
                >
                  <BookOpenCheck className="h-3.5 w-3.5" />
                  Open Workspace
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </div>
            </div>
          ))}
        </section>
      ) : (
        <div className="rounded-3xl border border-dashed border-slate-300 bg-white/60 p-10 text-center dark:border-slate-700 dark:bg-slate-900/40">
          <Layers className="mx-auto h-10 w-10 text-slate-400" />
          <h2 className="mt-3 text-base font-bold text-slate-900 dark:text-white">
            Start your first systematic literature review
          </h2>
          <p className="mx-auto mt-1 max-w-md text-xs text-slate-600 dark:text-slate-400 sm:text-sm">
            Search 7 free academic databases, screen with PRISMA 2020 rigor, parse local PDFs privately, appraise Risk of Bias, run Meta-Analysis &amp; GRADE, and mint a Zenodo DOI.
          </p>
          <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
            <Link
              href="/synth/add"
              prefetch={false}
              className="inline-flex items-center gap-2 rounded-xl bg-slate-900 px-5 py-2.5 text-xs font-semibold text-white hover:bg-slate-800 dark:bg-sky-600 dark:hover:bg-sky-500 sm:text-sm"
            >
              <FolderPlus className="h-4 w-4" />
              Create Review Project
            </Link>
            <Link
              href="/synth?tab=query"
              prefetch={false}
              className="inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-xs font-semibold text-slate-800 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 sm:text-sm"
            >
              Try Query Builder
            </Link>
            <Link
              href="/synth?tab=tagger"
              prefetch={false}
              className="inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-xs font-semibold text-slate-800 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 sm:text-sm"
            >
              Try RIS Tier Tagger
            </Link>
          </div>
        </div>
      )}

      <ByokKeyDialog
        open={showByok}
        onClose={() => setShowByok(false)}
        onSaved={(key) => setHasByok(Boolean(key.trim()))}
      />

      <ConfirmationModal
        isOpen={Boolean(deleteTarget)}
        title="Delete Review Project?"
        message={`This permanently removes "${deleteTarget?.title ?? ""}" along with all screening logs and extraction cells.`}
        confirmLabel="Delete Project"
        confirmVariant="destructive"
        isConfirming={deleting}
        onConfirm={handleDelete}
        onClose={() => setDeleteTarget(null)}
      />
    </div>
  );
}
