"use client";

import * as Sentry from "@sentry/nextjs";
import { useEffect } from "react";

import { isStaleServerActionError } from "@/lib/server-action-error";

// A stale action means the tab is running an older bundle than the deployment.
// Reload once to pick up the current one, but guard against a reload loop when
// reloading does not help (e.g. a CDN still serving the old document).
const STALE_ACTION_RELOAD_KEY = "sb:stale-server-action-reload";
const STALE_ACTION_RELOAD_WINDOW_MS = 30_000;

export default function Error({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  const staleAction = isStaleServerActionError(error);

  useEffect(() => {
    Sentry.captureException(error);
  }, [error]);

  useEffect(() => {
    if (!staleAction) return;

    const lastReload = Number(sessionStorage.getItem(STALE_ACTION_RELOAD_KEY) ?? 0);
    if (Date.now() - lastReload < STALE_ACTION_RELOAD_WINDOW_MS) return;

    sessionStorage.setItem(STALE_ACTION_RELOAD_KEY, String(Date.now()));
    window.location.reload();
  }, [staleAction]);

  return (
    <main className="flex min-h-[60vh] items-center justify-center px-6 py-16">
      <section className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-sm dark:border-slate-800 dark:bg-slate-950">
        <h1 className="text-xl font-semibold text-slate-900 dark:text-white">
          Something went wrong
        </h1>
        <p className="mt-3 text-sm text-slate-600 dark:text-slate-400">
          {staleAction
            ? "This page was loaded from an older version of the app. Reload to continue."
            : "Please try again. If the problem continues, it has been reported automatically."}
        </p>
        <button
          type="button"
          onClick={() => (staleAction ? window.location.reload() : reset())}
          className="sb-error-retry-button mt-6 rounded-lg px-4 py-2 text-sm font-medium"
        >
          {staleAction ? "Reload" : "Try again"}
        </button>

        {/* A retry re-renders the same page, so a persistent failure — a missing
            column, a bad deploy — accepts the click and shows this screen again.
            Say so instead of leaving the button looking broken, and give the
            reference Sentry recorded so a report can be matched to the event. */}
        {staleAction ? null : (
          <p className="mt-4 text-xs text-slate-500 dark:text-slate-400">
            Retrying re-renders this page. If it keeps landing here,{" "}
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="font-semibold underline underline-offset-2 hover:text-slate-900 dark:hover:text-slate-200"
            >
              reload it
            </button>
            .
          </p>
        )}

        {error.digest ? (
          <p className="mt-3 font-mono text-[11px] text-slate-400 dark:text-slate-500">
            Reference {error.digest}
          </p>
        ) : null}
      </section>
    </main>
  );
}
