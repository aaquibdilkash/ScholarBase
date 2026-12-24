/**
 * Reference UGC-NET cutoff bands (percentage of total marks) based on recent
 * published NTA cycles for Paper 1 + Paper 2 combined.
 *
 * Used strictly as an indicative benchmark gauge on CBT Mock scorecards — not
 * an official score prediction. Static in code so reads stay zero-compute.
 */
export type CutoffCategory = "UR" | "EWS" | "OBC_NCL" | "SC" | "ST";

export interface CutoffBand {
  jrfPercent: number;
  assistantProfessorPercent: number;
  phdPercent: number;
}

export const CUTOFF_CATEGORY_LABELS: Record<CutoffCategory, string> = {
  UR: "General (UR)",
  EWS: "EWS",
  OBC_NCL: "OBC-NCL",
  SC: "SC",
  ST: "ST",
};

const COMMERCE_CUTOFFS: Record<CutoffCategory, CutoffBand> = {
  UR: { jrfPercent: 68, assistantProfessorPercent: 60, phdPercent: 52 },
  EWS: { jrfPercent: 64, assistantProfessorPercent: 55, phdPercent: 48 },
  OBC_NCL: { jrfPercent: 62, assistantProfessorPercent: 54, phdPercent: 47 },
  SC: { jrfPercent: 57, assistantProfessorPercent: 49, phdPercent: 42 },
  ST: { jrfPercent: 55, assistantProfessorPercent: 47, phdPercent: 40 },
};

const MANAGEMENT_CUTOFFS: Record<CutoffCategory, CutoffBand> = {
  UR: { jrfPercent: 66, assistantProfessorPercent: 58, phdPercent: 50 },
  EWS: { jrfPercent: 62, assistantProfessorPercent: 53, phdPercent: 46 },
  OBC_NCL: { jrfPercent: 60, assistantProfessorPercent: 52, phdPercent: 45 },
  SC: { jrfPercent: 55, assistantProfessorPercent: 47, phdPercent: 40 },
  ST: { jrfPercent: 54, assistantProfessorPercent: 46, phdPercent: 39 },
};

/** Generic benchmark used for Paper 1 standalone drills and other subjects. */
const DEFAULT_CUTOFFS: Record<CutoffCategory, CutoffBand> = {
  UR: { jrfPercent: 68, assistantProfessorPercent: 60, phdPercent: 52 },
  EWS: { jrfPercent: 64, assistantProfessorPercent: 55, phdPercent: 48 },
  OBC_NCL: { jrfPercent: 62, assistantProfessorPercent: 54, phdPercent: 47 },
  SC: { jrfPercent: 56, assistantProfessorPercent: 48, phdPercent: 41 },
  ST: { jrfPercent: 54, assistantProfessorPercent: 46, phdPercent: 40 },
};

export interface SubjectCutoffReference {
  label: string;
  cycleLabel: string;
  bands: Record<CutoffCategory, CutoffBand>;
}

export function getCutoffReference(
  subjectSlug?: string | null,
): SubjectCutoffReference {
  const slug = (subjectSlug ?? "").toLowerCase();
  if (slug.includes("commerce")) {
    return {
      label: "UGC-NET Commerce (08)",
      cycleLabel: "Recent NTA reference band",
      bands: COMMERCE_CUTOFFS,
    };
  }
  if (slug.includes("management")) {
    return {
      label: "UGC-NET Management (17)",
      cycleLabel: "Recent NTA reference band",
      bands: MANAGEMENT_CUTOFFS,
    };
  }
  return {
    label: "UGC-NET General Target",
    cycleLabel: "Recent NTA reference band",
    bands: DEFAULT_CUTOFFS,
  };
}

export type CutoffStatus = "jrf" | "assistant_professor" | "phd" | "below";

export function evaluateCutoffStatus(
  scorePercent: number,
  band: CutoffBand,
): { status: CutoffStatus; label: string; gapToJrf: number } {
  const gapToJrf = Math.max(0, Math.round((band.jrfPercent - scorePercent) * 10) / 10);
  if (scorePercent >= band.jrfPercent) {
    return { status: "jrf", label: "Above JRF reference band", gapToJrf: 0 };
  }
  if (scorePercent >= band.assistantProfessorPercent) {
    return {
      status: "assistant_professor",
      label: "Above Assistant Professor band",
      gapToJrf,
    };
  }
  if (scorePercent >= band.phdPercent) {
    return {
      status: "phd",
      label: "Within PhD-only reference band",
      gapToJrf,
    };
  }
  return {
    status: "below",
    label: "Below recent PhD reference band",
    gapToJrf,
  };
}
