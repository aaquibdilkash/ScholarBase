/**
 * Standard Risk-of-Bias / Critical Appraisal instruments across all academic
 * disciplines (Medicine, Public Health, Psychology, Mixed Methods, Qualitative,
 * Finance/Economics, and CS/Engineering).
 */
export type RobJudgment = "LOW" | "SOME_CONCERNS" | "HIGH" | "UNASSESSED";

export interface RobTemplate {
  id: string;
  label: string;
  discipline: string;
  domains: Array<{ key: string; label: string; guidance: string }>;
}

export const ROB_TEMPLATES: RobTemplate[] = [
  {
    id: "rob2",
    label: "Cochrane RoB 2 (RCTs)",
    discipline: "Medicine · Clinical Trials · Health",
    domains: [
      { key: "d1", label: "D1: Randomization process", guidance: "Allocation sequence & concealment" },
      { key: "d2", label: "D2: Deviations from interventions", guidance: "Blinding & adherence" },
      { key: "d3", label: "D3: Missing outcome data", guidance: "Attrition & imputation" },
      { key: "d4", label: "D4: Outcome measurement", guidance: "Assessor blinding & validity" },
      { key: "d5", label: "D5: Selective reporting", guidance: "Pre-registered protocol match" },
    ],
  },
  {
    id: "robins_i",
    label: "ROBINS-I (Non-Randomized)",
    discipline: "Epidemiology · Policy · Economics",
    domains: [
      { key: "d1", label: "D1: Confounding", guidance: "Baseline confounding controls" },
      { key: "d2", label: "D2: Participant selection", guidance: "Selection into study" },
      { key: "d3", label: "D3: Intervention classification", guidance: "Clear exposure definition" },
      { key: "d4", label: "D4: Deviations from intended", guidance: "Co-interventions & switches" },
      { key: "d5", label: "D5: Missing data", guidance: "Incomplete outcome/covariate data" },
      { key: "d6", label: "D6: Outcome measurement", guidance: "Differential measurement bias" },
      { key: "d7", label: "D7: Reported result selection", guidance: "Multiple analyses/subgroups" },
    ],
  },
  {
    id: "nos",
    label: "Newcastle-Ottawa Scale (NOS)",
    discipline: "Cohort · Case-Control · Observational",
    domains: [
      { key: "s1", label: "S1: Representativeness", guidance: "Exposed cohort/cases representative" },
      { key: "s2", label: "S2: Comparison selection", guidance: "Same community/source population" },
      { key: "s3", label: "S3: Exposure ascertainment", guidance: "Secure records / validated tool" },
      { key: "c1", label: "C1: Comparability", guidance: "Controls for key confounders" },
      { key: "o1", label: "O1: Outcome assessment", guidance: "Blind/record linkage assessment" },
      { key: "o2", label: "O2: Follow-up adequacy", guidance: "Length & completeness of follow-up" },
    ],
  },
  {
    id: "jbi",
    label: "JBI Critical Appraisal",
    discipline: "Nursing · Cross-Sectional · Prevalence",
    domains: [
      { key: "j1", label: "Inclusion criteria defined", guidance: "Clear sample eligibility rules" },
      { key: "j2", label: "Setting & subjects described", guidance: "Adequate context detail" },
      { key: "j3", label: "Valid exposure measurement", guidance: "Reliable, standardized metric" },
      { key: "j4", label: "Objective criteria used", guidance: "Standardized condition definition" },
      { key: "j5", label: "Confounders addressed", guidance: "Identified & statistically adjusted" },
      { key: "j6", label: "Appropriate statistics", guidance: "Valid inferential model used" },
    ],
  },
  {
    id: "mmat",
    label: "MMAT 2018 (Mixed Methods)",
    discipline: "Mixed Methods · Education · Social Science",
    domains: [
      { key: "m1", label: "Rationale for mixed methods", guidance: "Adequate justification given" },
      { key: "m2", label: "Effective integration", guidance: "Qual & quant components integrated" },
      { key: "m3", label: "Integrated interpretation", guidance: "Outputs meaningfully synthesized" },
      { key: "m4", label: "Divergences addressed", guidance: "Contradictions explicitly examined" },
      { key: "m5", label: "Component quality criteria", guidance: "Both arms adhere to tradition rigor" },
    ],
  },
  {
    id: "casp",
    label: "CASP Qualitative Checklist",
    discipline: "Qualitative · Humanities · Management",
    domains: [
      { key: "c1", label: "Clear aims & qualitative fit", guidance: "Methodology matches RQ" },
      { key: "c2", label: "Recruitment & data collection", guidance: "Appropriate sampling/saturation" },
      { key: "c3", label: "Researcher reflexivity", guidance: "Role & potential bias examined" },
      { key: "c4", label: "Ethical considerations", guidance: "IRB/consent addressed" },
      { key: "c5", label: "Rigorous analysis & findings", guidance: "Clear coding, quotes, transferability" },
    ],
  },
  {
    id: "empirical_cs",
    label: "Empirical / CS Benchmark Rubric",
    discipline: "Finance · Management · AI / ML · Engineering",
    domains: [
      { key: "e1", label: "Identification / Baseline rigor", guidance: "Causal strategy or strong SOTA baselines" },
      { key: "e2", label: "Dataset & sample transparency", guidance: "Size, splits, time window disclosed" },
      { key: "e3", label: "Robustness / Ablation checks", guidance: "Sensitivity, placebo, or ablation tests" },
      { key: "e4", label: "Reproducibility & code/data", guidance: "Open code, data, or exact spec" },
      { key: "e5", label: "External validity & limitations", guidance: "Boundary conditions disclosed" },
    ],
  },
];

export function computeOverallRob(judgments: RobJudgment[]): RobJudgment {
  const assessed = judgments.filter((j) => j !== "UNASSESSED");
  if (assessed.length === 0) return "UNASSESSED";
  if (assessed.includes("HIGH")) return "HIGH";
  if (assessed.includes("SOME_CONCERNS")) return "SOME_CONCERNS";
  return "LOW";
}
