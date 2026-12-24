export type LocalPracticeStatus = "attempted" | "solved" | "revise";

export function practiceStorageKey(userId?: string | null): string {
  return `sb:exam-prep:practice:${userId ?? "anon"}`;
}

export function readPracticeStatus(
  storageKey: string,
  questionId: string,
): LocalPracticeStatus | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(storageKey);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Record<string, LocalPracticeStatus>;
    const val = parsed?.[questionId];
    return val === "attempted" || val === "solved" || val === "revise" ? val : null;
  } catch {
    return null;
  }
}

export function writePracticeStatus(
  storageKey: string,
  questionId: string,
  status: LocalPracticeStatus | null,
): void {
  if (typeof window === "undefined") return;
  try {
    const raw = window.localStorage.getItem(storageKey);
    const parsed: Record<string, LocalPracticeStatus> = raw ? JSON.parse(raw) : {};
    if (status === null) {
      delete parsed[questionId];
    } else {
      parsed[questionId] = status;
    }
    window.localStorage.setItem(storageKey, JSON.stringify(parsed));
  } catch {
    // Ignore storage quota / private-mode errors cleanly.
  }
}

export function readPracticeMap(
  storageKey: string,
): Record<string, LocalPracticeStatus> {
  if (typeof window === "undefined") return {};
  try {
    const raw = window.localStorage.getItem(storageKey);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, LocalPracticeStatus>;
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

export interface SrsEntry {
  /** Number of consecutive successful reviews (0..3+). */
  step: number;
  /** Epoch ms when the card is next due for review. */
  dueAt: number;
  /** Epoch ms when the card was last reviewed. */
  lastReviewedAt: number;
}

const SRS_INTERVAL_DAYS = [1, 3, 7, 21] as const;
const DAY_MS = 24 * 60 * 60 * 1000;

export function srsStorageKey(userId?: string | null): string {
  return `sb:exam-prep:srs:${userId ?? "anon"}`;
}

export function computeNextSrsEntry(
  prev: SrsEntry | undefined,
  grade: "again" | "good",
  now = Date.now(),
): SrsEntry {
  const nextStep =
    grade === "again"
      ? 0
      : Math.min(SRS_INTERVAL_DAYS.length - 1, (prev?.step ?? -1) + 1);
  const days = SRS_INTERVAL_DAYS[nextStep];
  return {
    step: nextStep,
    dueAt: now + days * DAY_MS,
    lastReviewedAt: now,
  };
}

export function readSrsMap(storageKey: string): Record<string, SrsEntry> {
  if (typeof window === "undefined") return {};
  try {
    const raw = window.localStorage.getItem(storageKey);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, SrsEntry>;
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

export function recordSrsReview(
  storageKey: string,
  questionId: string,
  grade: "again" | "good",
  now = Date.now(),
): SrsEntry {
  const map = readSrsMap(storageKey);
  const next = computeNextSrsEntry(map[questionId], grade, now);
  if (typeof window !== "undefined") {
    try {
      map[questionId] = next;
      window.localStorage.setItem(storageKey, JSON.stringify(map));
    } catch {
      // Ignore storage quota / private-mode errors cleanly.
    }
  }
  return next;
}

export function getDueSrsQuestionIds(
  candidateIds: readonly string[],
  srsMap: Record<string, SrsEntry>,
  now = Date.now(),
  limit = 15,
): string[] {
  const due: Array<{ id: string; dueAt: number }> = [];
  const seen = new Set<string>();
  for (const id of candidateIds) {
    if (seen.has(id)) continue;
    seen.add(id);
    const entry = srsMap[id];
    const dueAt = entry?.dueAt ?? 0;
    if (dueAt <= now) {
      due.push({ id, dueAt });
    }
  }
  return due
    .toSorted((a, b) => a.dueAt - b.dueAt)
    .slice(0, limit)
    .map((item) => item.id);
}

