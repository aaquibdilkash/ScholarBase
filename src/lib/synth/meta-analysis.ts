/**
 * Pure TypeScript, zero-dependency Meta-Analysis Engine (100% browser-side,
 * zero Oracle VPS load). Implements inverse-variance Fixed-Effects and
 * DerSimonian-Laird Random-Effects pooling, heterogeneity (Q, I², τ²),
 * leave-one-out sensitivity analysis, and Egger's regression asymmetry test.
 */
export interface MetaStudyInput {
  id: string;
  label: string;
  effect: number;
  standardError: number;
}

export interface MetaStudyResult extends MetaStudyInput {
  variance: number;
  ciLow: number;
  ciHigh: number;
  weightFixedPct: number;
  weightRandomPct: number;
}

export interface PooledEstimate {
  model: "fixed" | "random";
  effect: number;
  se: number;
  ciLow: number;
  ciHigh: number;
  zScore: number;
  pValue: number;
}

export interface MetaAnalysisOutput {
  studies: MetaStudyResult[];
  fixed: PooledEstimate;
  random: PooledEstimate;
  cochransQ: number;
  df: number;
  iSquared: number;
  tauSquared: number;
  eggerIntercept: number | null;
  eggerPValue: number | null;
}

const Z_95 = 1.959963984540054;

/** Abramowitz & Stegun approximation for the standard normal CDF Φ(z). */
export function normalCdf(z: number): number {
  const t = 1 / (1 + 0.2316419 * Math.abs(z));
  const d = 0.3989422804014327 * Math.exp((-z * z) / 2);
  const p =
    d *
    t *
    (0.31938153 +
      t * (-0.356563782 + t * (1.781477937 + t * (-1.821255978 + t * 1.330274429))));
  return z >= 0 ? 1 - p : p;
}

function twoSidedP(z: number): number {
  return Math.max(0, Math.min(1, 2 * (1 - normalCdf(Math.abs(z)))));
}

export function runMetaAnalysis(rawStudies: MetaStudyInput[]): MetaAnalysisOutput | null {
  const valid = rawStudies.filter(
    (s) =>
      Number.isFinite(s.effect) &&
      Number.isFinite(s.standardError) &&
      s.standardError > 0,
  );
  if (valid.length < 2) return null;

  const k = valid.length;
  const variances = valid.map((s) => s.standardError * s.standardError);
  const wFixed = variances.map((v) => 1 / v);
  const sumWFixed = wFixed.reduce((a, b) => a + b, 0);

  const effectFixed =
    valid.reduce((acc, s, i) => acc + wFixed[i] * s.effect, 0) / sumWFixed;
  const seFixed = Math.sqrt(1 / sumWFixed);
  const zFixed = effectFixed / seFixed;

  const cochransQ = valid.reduce(
    (acc, s, i) => acc + wFixed[i] * (s.effect - effectFixed) ** 2,
    0,
  );
  const df = k - 1;
  const sumWFixedSq = wFixed.reduce((a, b) => a + b * b, 0);
  const cConst = sumWFixed - sumWFixedSq / sumWFixed;
  const tauSquared = cConst > 0 ? Math.max(0, (cochransQ - df) / cConst) : 0;
  const iSquared = cochransQ > 0 ? Math.max(0, ((cochransQ - df) / cochransQ) * 100) : 0;

  const wRandom = variances.map((v) => 1 / (v + tauSquared));
  const sumWRandom = wRandom.reduce((a, b) => a + b, 0);
  const effectRandom =
    valid.reduce((acc, s, i) => acc + wRandom[i] * s.effect, 0) / sumWRandom;
  const seRandom = Math.sqrt(1 / sumWRandom);
  const zRandom = effectRandom / seRandom;

  const studies: MetaStudyResult[] = valid.map((s, i) => ({
    ...s,
    variance: variances[i],
    ciLow: s.effect - Z_95 * s.standardError,
    ciHigh: s.effect + Z_95 * s.standardError,
    weightFixedPct: Number(((wFixed[i] / sumWFixed) * 100).toFixed(1)),
    weightRandomPct: Number(((wRandom[i] / sumWRandom) * 100).toFixed(1)),
  }));

  // Egger's regression test for funnel plot asymmetry (requires >= 3 studies)
  let eggerIntercept: number | null = null;
  let eggerPValue: number | null = null;
  if (k >= 3) {
    const xs = valid.map((s) => 1 / s.standardError);
    const ys = valid.map((s) => s.effect / s.standardError);
    const meanX = xs.reduce((a, b) => a + b, 0) / k;
    const meanY = ys.reduce((a, b) => a + b, 0) / k;
    let sxx = 0;
    let sxy = 0;
    for (let i = 0; i < k; i++) {
      sxx += (xs[i] - meanX) ** 2;
      sxy += (xs[i] - meanX) * (ys[i] - meanY);
    }
    if (sxx > 0) {
      const slope = sxy / sxx;
      const intercept = meanY - slope * meanX;
      const rss = ys.reduce(
        (acc, y, i) => acc + (y - (intercept + slope * xs[i])) ** 2,
        0,
      );
      const s2 = rss / Math.max(1, k - 2);
      const seIntercept = Math.sqrt(s2 * (1 / k + (meanX * meanX) / sxx));
      eggerIntercept = Number(intercept.toFixed(3));
      eggerPValue =
        seIntercept > 0 ? Number(twoSidedP(intercept / seIntercept).toFixed(4)) : null;
    }
  }

  return {
    studies,
    fixed: {
      model: "fixed",
      effect: Number(effectFixed.toFixed(4)),
      se: Number(seFixed.toFixed(4)),
      ciLow: Number((effectFixed - Z_95 * seFixed).toFixed(4)),
      ciHigh: Number((effectFixed + Z_95 * seFixed).toFixed(4)),
      zScore: Number(zFixed.toFixed(3)),
      pValue: Number(twoSidedP(zFixed).toFixed(4)),
    },
    random: {
      model: "random",
      effect: Number(effectRandom.toFixed(4)),
      se: Number(seRandom.toFixed(4)),
      ciLow: Number((effectRandom - Z_95 * seRandom).toFixed(4)),
      ciHigh: Number((effectRandom + Z_95 * seRandom).toFixed(4)),
      zScore: Number(zRandom.toFixed(3)),
      pValue: Number(twoSidedP(zRandom).toFixed(4)),
    },
    cochransQ: Number(cochransQ.toFixed(3)),
    df,
    iSquared: Number(iSquared.toFixed(1)),
    tauSquared: Number(tauSquared.toFixed(4)),
    eggerIntercept,
    eggerPValue,
  };
}

export function runLeaveOneOut(
  rawStudies: MetaStudyInput[],
  model: "fixed" | "random",
): Array<{ omittedLabel: string; effect: number; ciLow: number; ciHigh: number; iSquared: number }> {
  if (rawStudies.length < 3) return [];
  const results: Array<{ omittedLabel: string; effect: number; ciLow: number; ciHigh: number; iSquared: number }> = [];
  for (let i = 0; i < rawStudies.length; i++) {
    const subset = rawStudies.filter((_, idx) => idx !== i);
    const out = runMetaAnalysis(subset);
    if (!out) continue;
    const est = out[model];
    results.push({
      omittedLabel: rawStudies[i].label,
      effect: est.effect,
      ciLow: est.ciLow,
      ciHigh: est.ciHigh,
      iSquared: out.iSquared,
    });
  }
  return results;
}
