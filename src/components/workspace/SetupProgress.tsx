"use client";

import { Check } from "lucide-react";
import { Fragment } from "react";

export type SetupProgressStep = {
  id: string;
  label: string;
  description: string;
  complete?: boolean;
};

export function SetupProgress({
  steps,
  current,
  onSelect,
}: {
  steps: readonly SetupProgressStep[];
  current: string;
  onSelect: (id: string) => void;
}) {
  return (
    <nav aria-label="Setup progress" className="sb-card p-3 sm:p-4">
      <ol className="flex items-center gap-2">
        {steps.map((step, index) => {
          const active = current === step.id;
          return (
            <Fragment key={step.id}>
              <li className="min-w-0 flex-1">
              <button
                type="button"
                onClick={() => onSelect(step.id)}
                aria-current={active ? "step" : undefined}
                className={`flex w-full min-w-0 items-center gap-3 rounded-xl px-3 py-2.5 text-left transition ${active ? "bg-slate-950 text-white shadow-sm dark:bg-slate-100 dark:text-slate-950" : "hover:bg-slate-100 dark:hover:bg-slate-900"}`}
              >
                <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-xs font-semibold ${step.complete ? "bg-emerald-500 text-white" : active ? "bg-slate-900 text-white dark:bg-slate-950" : "border border-[var(--card-border)] bg-[var(--input-bg)] text-slate-700 dark:text-slate-200"}`}>
                  {step.complete ? <Check className="h-4 w-4" aria-hidden="true" /> : index + 1}
                </span>
                <span className="min-w-0">
                  <span className={`block truncate text-sm font-semibold ${active ? "" : "text-slate-900 dark:text-slate-100"}`}>{step.label}</span>
                  <span className={`block truncate text-xs ${active ? "text-white/70 dark:text-slate-600" : "text-slate-500 dark:text-slate-400"}`}>{step.description}</span>
                </span>
              </button>
              </li>
              {index < steps.length - 1 ? <span className="hidden h-px min-w-4 flex-1 bg-[var(--card-border)] sm:block" aria-hidden="true" /> : null}
            </Fragment>
          );
        })}
      </ol>
    </nav>
  );
}
