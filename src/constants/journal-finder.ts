export const JOURNAL_FINDER_MIN_ABSTRACT_CHARACTERS = 100;
export const JOURNAL_FINDER_MAX_ABSTRACT_CHARACTERS = 6_000;
export const JOURNAL_FINDER_RESULT_LIMIT = 20;
// Cosine similarity floor for Xenova/all-MiniLM-L6-v2 between an abstract and
// journal scope/subject metadata. Below this, matches are surfaced with a
// low-confidence warning instead of being labeled "Best match".
export const JOURNAL_FINDER_MIN_SIMILARITY = 0.32;
