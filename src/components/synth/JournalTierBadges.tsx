"use client";

import type { AbdcTier, Quartile, WosIndex } from "@prisma/client";

const BADGE_BASE =
  "inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-semibold tracking-tight";

export function formatAbdcLabel(tier: AbdcTier | null | undefined): string | null {
  if (!tier || tier === "NONE") return null;
  return tier === "A_STAR" ? "ABDC A*" : `ABDC ${tier}`;
}

export function JournalTierBadges({
  abdcRanking,
  scopusQuartile,
  wosIndex,
  jcrImpactFactor,
  compact = false,
}: {
  abdcRanking?: AbdcTier | null;
  scopusQuartile?: Quartile | null;
  wosIndex?: WosIndex | null;
  jcrImpactFactor?: number | null;
  compact?: boolean;
}) {
  const abdc = formatAbdcLabel(abdcRanking);
  const scopus =
    scopusQuartile && scopusQuartile !== "NONE" ? `Scopus ${scopusQuartile}` : null;
  const wos = wosIndex && wosIndex !== "NONE" ? `WoS ${wosIndex}` : null;
  const jcr =
    jcrImpactFactor != null && jcrImpactFactor > 0
      ? `IF ${jcrImpactFactor.toFixed(1)}`
      : null;

  if (!abdc && !scopus && !wos && !jcr) {
    return compact ? null : (
      <span className={`${BADGE_BASE} bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300`}>
        Unranked / Pending Tier
      </span>
    );
  }

  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {abdc && (
        <span
          className={`${BADGE_BASE} ${
            abdcRanking === "A_STAR" || abdcRanking === "A"
              ? "bg-amber-100 text-amber-800 dark:bg-amber-500/20 dark:text-amber-200"
              : "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-200"
          }`}
        >
          {abdc}
        </span>
      )}
      {scopus && (
        <span
          className={`${BADGE_BASE} ${
            scopusQuartile === "Q1"
              ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-500/20 dark:text-emerald-200"
              : "bg-blue-100 text-blue-800 dark:bg-blue-500/20 dark:text-blue-200"
          }`}
        >
          {scopus}
        </span>
      )}
      {wos && (
        <span className={`${BADGE_BASE} bg-purple-100 text-purple-800 dark:bg-purple-500/20 dark:text-purple-200`}>
          {wos}
        </span>
      )}
      {jcr && (
        <span className={`${BADGE_BASE} bg-sky-100 text-sky-800 dark:bg-sky-500/20 dark:text-sky-200`}>
          {jcr}
        </span>
      )}
    </div>
  );
}
