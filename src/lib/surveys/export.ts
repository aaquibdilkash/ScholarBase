import type { SkipRule } from "@/types/survey";

/**
 * Research-grade export builder: produces a Codebook (data dictionary) and a
 * flat Raw Data matrix from a fully-loaded survey. Pure functions — no DB
 * or React imports — so the same logic powers XLSX and CSV outputs.
 */

export const NA_SKIPPED = "NA_SKIPPED";

export interface ExportQuestion {
  id: string;
  type: string;
  title: string;
  required: boolean;
  order: number;
  minValue: number | null;
  maxValue: number | null;
  archivedAt: Date | null;
  shuffleOptions: boolean;
  skipLogic: unknown;
  columnLabels: unknown;
  matrixMode?: "SINGLE" | "MULTIPLE";
  options: Array<{ value: string; label: string; order: number }>;
}

export interface ExportResponse {
  id: string;
  createdAt: Date;
  editedAt: Date | null;
  startedAt: Date;
  completedAt: Date | null;
  consentedAt: Date | null;
  isAnonymous: boolean;
  assignedCondition?: string | null;
  screenedOut?: boolean;
  meta?: Record<string, string> | null;
  respondent: { name: string | null; handle: string | null } | null;
  answers: Array<{ questionId: string; value: unknown }>;
}

export interface ExportSurvey {
  title: string;
  privacy: string;
  timestampPrivacy?: "EXACT" | "DAY" | "NONE";
  questions: ExportQuestion[];
}

function formatExportTimestamp(
  date: Date | null | undefined,
  mode: "EXACT" | "DAY" | "NONE" = "EXACT",
): string {
  if (!date || mode === "NONE") return "";
  const iso = date.toISOString();
  return mode === "DAY" ? iso.slice(0, 10) : iso;
}

/**
 * Strip respondent identity from a response that must not reveal it.
 *
 * THE shared redaction: the CSV/XLSX export route and `getSurveyResponses`
 * both call this, so a third read path cannot be added later that forgets the
 * rule. `forceAnonymous` covers survey-level anonymity (`privacy ===
 * "ANONYMOUS"`), where the per-response flag may have been submitted as false
 * by a client that ignored the UI.
 *
 * `respondentId` is nulled alongside the joined `respondent` relation —
 * nulling only the relation would still ship the raw user id, which is
 * identity. The `isAnonymous` flag itself is preserved: callers still need
 * to know a response IS anonymous.
 */
export function redactRespondentIdentity<
  T extends { isAnonymous: boolean; respondent: unknown },
>(response: T, forceAnonymous: boolean = false): T {
  if (!forceAnonymous && !response.isAnonymous) return response;
  const redacted = { ...response, respondent: null } as T;
  if ("respondentId" in redacted) {
    (redacted as { respondentId: unknown }).respondentId = null;
  }
  return redacted;
}

/** One codebook entry per exported variable (matrix rows are flattened). */
export function buildCodebook(survey: ExportSurvey): string[][] {
  const rows: string[][] = [
    ["Variable", "Question Text", "Type", "Required", "Options / Scale", "Notes"],
  ];
  for (const q of survey.questions.toSorted((a, b) => a.order - b.order)) {
    const notes: string[] = [];
    if (q.archivedAt) notes.push("Archived question (historical data)");
    if (q.shuffleOptions) {
      notes.push("Option order was randomized per respondent (seed on response row)");
    }
    const rules = Array.isArray(q.skipLogic) ? (q.skipLogic as SkipRule[]) : [];
    if (rules.length > 0) {
      notes.push(`Skip logic applied; hidden answers are coded ${NA_SKIPPED} (not applicable)`);
    }

    const isMatrix = q.type === "MATRIX_LIKERT";
    const matrixRows = isMatrix ? q.options : [];
    const columns = isMatrix
      ? Array.isArray(q.columnLabels)
        ? (q.columnLabels as string[])
        : []
      : [];

    const scale =
      q.type === "LINEAR_SCALE" || q.type === "RATING" || q.type === "LIKERT_SCALE"
        ? `Min ${q.minValue ?? "-"} / Max ${q.maxValue ?? "-"}`
        : "";

    if (isMatrix) {
      if (q.matrixMode === "MULTIPLE") notes.push("Multiple selections allowed per row");
      // One variable per matrix row; cell values are the column labels.
      matrixRows.forEach((row, r) => {
        rows.push([
          variableName(q, r),
          `${q.title} — row: ${row.label}`,
          q.type,
          q.required ? "Yes" : "No",
          columns.join(" | "),
          notes.join("; "),
        ]);
      });
    } else {
      const optionText = q.options
        .slice()
        .sort((a, b) => a.order - b.order)
        .map((o) => `${o.value} = ${o.label}`)
        .join("; ");
      rows.push([
        variableName(q),
        q.title,
        q.type,
        q.required ? "Yes" : "No",
        [scale, optionText].filter(Boolean).join(" ; "),
        notes.join("; "),
      ]);
    }
  }
  rows.push(
    [],
    ["Convention", "Meaning"],
    [NA_SKIPPED, "Question hidden by skip logic — not applicable, not missing"],
    ["(empty cell)", "Question shown but not answered (optional question)"],
  );
  return rows;
}

/**
 * Build the flat raw-data matrix. Returns header + one row per response.
 * `includeIdentity` is false for anonymous surveys — identity columns are
 * stripped server-side so deanonymization can never happen at export time.
 */
export function buildRawData(
  survey: ExportSurvey,
  responses: ExportResponse[],
  includeIdentity: boolean,
  anonymize: boolean = false,
): string[][] {
  const questions = survey.questions.toSorted((a, b) => a.order - b.order);

  type Variable = {
    key: string;
    header: string;
    render: (value: unknown) => string;
  };
  const variables: Variable[] = [];
  for (const q of questions) {
    if (q.type === "MATRIX_LIKERT") {
      const columns = Array.isArray(q.columnLabels)
        ? (q.columnLabels as string[])
        : [];
      q.options.forEach((row) => {
        variables.push({
          key: `${q.id}::${row.value}`,
          header: variableName(q, q.options.indexOf(row)),
          render: (value) => {
            if (!value || typeof value !== "object") return "";
            const idx = (value as Record<string, unknown>)[row.value];
            const indexes = Array.isArray(idx) ? idx : [idx];
            return indexes
              .map((candidate) => Number(candidate))
              .filter((n) => Number.isInteger(n) && n >= 1 && n <= columns.length)
              .map((n) => columns[n - 1])
              .join(" | ");
          },
        });
      });
    } else if (
      q.type === "MULTIPLE_CHOICE" ||
      q.type === "CHECKBOXES" ||
      q.type === "DROPDOWN"
    ) {
      variables.push({
        key: q.id,
        header: variableName(q),
        render: (value) => choiceCell(q, value),
      });
    } else {
      // SHORT_TEXT, LONG_TEXT, RATING, LINEAR_SCALE, LIKERT_SCALE, DATE
      variables.push({
        key: q.id,
        header: variableName(q),
        render: (value) =>
          value === null || value === undefined ? "" : String(value),
      });
    }
  }

  const tsMode = survey.timestampPrivacy ?? "EXACT";
  const hasCondition = responses.some((r) => Boolean(r.assignedCondition));
  const hasScreenOut = responses.some((r) => Boolean(r.screenedOut));
  const metaKeys = [
    ...new Set(
      responses.flatMap((r) =>
        r.meta && typeof r.meta === "object" && !Array.isArray(r.meta)
          ? Object.keys(r.meta)
          : [],
      ),
    ),
  ].toSorted();

  const metaHeaders = ["response_id", "submitted_at", "updated_at", "duration_seconds"];
  if (survey.privacy !== "ANONYMOUS") metaHeaders.push("consented_at");
  // Identity columns are included only when the requester is the owner (or admin)
  // AND the survey is not anonymous. Forced anonymization strips them regardless.
  const includeIdentityColumns = includeIdentity && !anonymize;
  if (includeIdentityColumns) metaHeaders.push("is_anonymous", "respondent_handle");
  if (hasCondition) metaHeaders.push("assigned_condition");
  if (hasScreenOut) metaHeaders.push("screened_out");
  for (const k of metaKeys) metaHeaders.push(k);

  const header = [...metaHeaders, ...variables.map((v) => v.header)];
  const questionById = new Map(questions.map((q) => [q.id, q]));
  const compiledSkipRules = questions.flatMap((q) => {
    if (!Array.isArray(q.skipLogic)) return [];
    return (q.skipLogic as SkipRule[]).map((rule) => ({
      triggerId: q.id,
      rule,
      targetIds: questions
        .filter((other) => other.order > q.order && other.order < rule.skipToOrder)
        .map((other) => other.id),
    }));
  });

  const rows = responses.map((response) => {
    const answerById = new Map(
      response.answers.map((a) => [a.questionId, a.value]),
    );
    // Recompute skip-logic visibility per response so hidden questions get
    // the NA_SKIPPED code instead of an ambiguous blank.
    const skipped = new Set<string>();
    for (const { triggerId, rule, targetIds } of compiledSkipRules) {
      if (targetIds.length === 0) continue;
      const values = toAnswerList(answerById.get(triggerId));
      const matched =
        rule.operator === "equals"
          ? values.includes(rule.value)
          : rule.operator === "not_equals"
            ? !values.includes(rule.value)
            : values.some((v) => v.includes(rule.value));
      if (matched) {
        for (const id of targetIds) skipped.add(id);
      }
    }

    const durationSeconds =
      response.completedAt && response.startedAt
        ? Math.max(
            0,
            Math.round(
              (response.completedAt.getTime() - response.startedAt.getTime()) / 1000,
            ),
          )
        : "";

    const meta: string[] = [
      response.id,
      formatExportTimestamp(response.createdAt, tsMode),
      formatExportTimestamp(response.editedAt, tsMode),
      String(durationSeconds),
    ];
    if (survey.privacy !== "ANONYMOUS") {
      meta.push(formatExportTimestamp(response.consentedAt, tsMode));
    }
    if (includeIdentity && !anonymize) {
      meta.push(
        response.isAnonymous ? "true" : "false",
        response.isAnonymous ? "" : (response.respondent?.handle ?? ""),
      );
    }
    if (hasCondition) meta.push(response.assignedCondition ?? "");
    if (hasScreenOut) meta.push(response.screenedOut ? "true" : "false");
    for (const k of metaKeys) {
      const val =
        response.meta && typeof response.meta === "object" && !Array.isArray(response.meta)
          ? (response.meta as Record<string, unknown>)[k]
          : undefined;
      meta.push(val === undefined || val === null ? "" : String(val));
    }

    const cells = variables.map((v) => {
      const q = questionById.get(v.key.split("::")[0]);
      if (!q) return "";
      if (skipped.has(q.id)) return NA_SKIPPED;
      return v.render(answerById.get(q.id));
    });

    return [...meta, ...cells];
  });

  return [header, ...rows];
}

/** RFC 4180 CSV with UTF-8 BOM so Excel opens UTF-8 text correctly. */
export function toCsv(rows: string[][]): string {
  const escape = (cell: string) => {
    // Prevent spreadsheet applications from interpreting user-controlled text
    // as a formula when the CSV is opened.
    const safeCell = /^[=+\-@\t\r\n]/.test(cell) ? `'${cell}` : cell;
    return /[",\n\r]/.test(safeCell)
      ? `"${safeCell.replace(/"/g, '""')}"`
      : safeCell;
  };
  const body = rows.map((row) => row.map(escape).join(",")).join("\r\n");
  return `\uFEFF${body}\r\n`;
}


/** Resolve a stored answer value to display label(s) for choice questions. */
function toAnswerList(value: unknown): string[] {
  if (Array.isArray(value)) return value.map(String);
  if (typeof value === "string") {
    try {
      const parsed = JSON.parse(value);
      if (Array.isArray(parsed)) return parsed.map(String);
    } catch {
      // plain string answer
    }
    return [value];
  }
  return [];
}

function choiceCell(q: ExportQuestion, value: unknown): string {
  const byValue = new Map(q.options.map((o) => [o.value, o.label]));
  return toAnswerList(value)
    .map((v) => byValue.get(v) ?? v)
    .join("; ");
}

/** Human-readable variable name: Q1, Q2, ... Q12r3 for matrix rows. */
export function variableName(question: ExportQuestion, rowIndex?: number): string {
  const base = `Q${question.order + 1}`;
  return rowIndex === undefined ? base : `${base}r${rowIndex + 1}`;
}

/**
 * Generate an SPSS `.sps` syntax file that applies variable labels, value
 * labels, and explicit missing-value codes (-99 skipped by logic, -98 blank)
 * to the exported dataset in one click.
 */
export function buildSpssSyntax(survey: ExportSurvey): string {
  const escapeSpss = (text: string) =>
    text.replace(/[\r\n]+/g, " ").replace(/'/g, "''").trim();

  const lines: string[] = [
    `* ScholarBase SPSS Syntax File for: ${escapeSpss(survey.title)}.`,
    `* Run this file after importing the accompanying Numeric CSV.`,
    `* Missing codes: -99 = Skipped by logic (NA_SKIPPED), -98 = Left blank.`,
    "",
  ];

  const sorted = survey.questions.toSorted((a, b) => a.order - b.order);
  const allVars: string[] = [];

  for (const q of sorted) {
    if (q.type === "INFO_BLOCK") continue;
    if (q.type === "MATRIX_LIKERT") {
      const cols = Array.isArray(q.columnLabels) ? (q.columnLabels as string[]) : [];
      q.options.forEach((row, r) => {
        const vName = variableName(q, r);
        allVars.push(vName);
        lines.push(`VARIABLE LABELS ${vName} '${escapeSpss(`${q.title} — ${row.label}`)}'.`);
        if (cols.length > 0) {
          lines.push(`VALUE LABELS ${vName}`);
          cols.forEach((col, ci) => {
            lines.push(`  ${ci + 1} '${escapeSpss(col)}'`);
          });
          lines.push(`  -99 'Skipped by logic' -98 'Not answered'.`);
        }
      });
    } else {
      const vName = variableName(q);
      allVars.push(vName);
      lines.push(`VARIABLE LABELS ${vName} '${escapeSpss(q.title)}'.`);
      if (
        (q.type === "MULTIPLE_CHOICE" || q.type === "DROPDOWN") &&
        q.options.length > 0
      ) {
        lines.push(`VALUE LABELS ${vName}`);
        q.options
          .toSorted((a, b) => a.order - b.order)
          .forEach((opt, oi) => {
            lines.push(`  ${oi + 1} '${escapeSpss(opt.label)}'`);
          });
        lines.push(`  -99 'Skipped by logic' -98 'Not answered'.`);
      }
    }
  }

  if (allVars.length > 0) {
    lines.push("", `MISSING VALUES ${allVars.join(" ")} (-99, -98).`, "EXECUTE.");
  }
  return lines.join("\n") + "\n";
}

/**
 * Build a numeric-coded CSV matrix suitable for SPSS / Stata / R factor
 * analysis. Choice questions map to 1-indexed integers matching `buildSpssSyntax`,
 * skipped questions emit `-99`, and unanswered questions emit `-98`.
 */
export function buildNumericCsv(
  survey: ExportSurvey,
  responses: ExportResponse[],
): string {
  const tsMode = survey.timestampPrivacy ?? "EXACT";
  const questions = survey.questions
    .toSorted((a, b) => a.order - b.order)
    .filter((q) => q.type !== "INFO_BLOCK");

  const numericMetaKeys = [
    ...new Set(
      responses.flatMap((r) =>
        r.meta && typeof r.meta === "object" && !Array.isArray(r.meta)
          ? Object.keys(r.meta)
          : [],
      ),
    ),
  ].toSorted();
  const metaHeaders = [
    "response_id",
    "submitted_at",
    "duration_seconds",
    "assigned_condition",
    "screened_out",
    ...numericMetaKeys,
  ];
  const headers: string[] = [...metaHeaders];
  for (const q of questions) {
    if (q.type === "MATRIX_LIKERT") {
      q.options.forEach((_, r) => headers.push(variableName(q, r)));
    } else {
      headers.push(variableName(q));
    }
  }

  const rows = responses.map((response) => {
    const answerById = new Map(response.answers.map((a) => [a.questionId, a.value]));
    const skipped = new Set<string>();
    for (const q of questions) {
      if (!Array.isArray(q.skipLogic)) continue;
      for (const rule of q.skipLogic as SkipRule[]) {
        if (rule.action === "disqualify") continue;
        const list = toAnswerList(answerById.get(q.id));
        const matched =
          rule.operator === "equals"
            ? list.includes(rule.value)
            : rule.operator === "not_equals"
              ? !list.includes(rule.value)
              : list.some((v) => v.includes(rule.value));
        if (matched) {
          for (const other of questions) {
            if (other.order > q.order && other.order < rule.skipToOrder) {
              skipped.add(other.id);
            }
          }
        }
      }
    }

    const dur =
      response.completedAt && response.startedAt
        ? Math.max(0, Math.round((response.completedAt.getTime() - response.startedAt.getTime()) / 1000))
        : "";
    const meta = [
      response.id,
      formatExportTimestamp(response.createdAt, tsMode),
      String(dur),
      response.assignedCondition ?? "",
      response.screenedOut ? "1" : "0",
      ...numericMetaKeys.map((k) => {
        const val =
          response.meta && typeof response.meta === "object" && !Array.isArray(response.meta)
            ? (response.meta as Record<string, unknown>)[k]
            : undefined;
        return val === undefined || val === null ? "" : String(val);
      }),
    ];
    const cells: string[] = [];
    for (const q of questions) {
      if (q.type === "MATRIX_LIKERT") {
        const val = answerById.get(q.id);
        for (const row of q.options) {
          if (skipped.has(q.id)) {
            cells.push("-99");
          } else if (!val || typeof val !== "object") {
            cells.push("-98");
          } else {
            const entry = (val as Record<string, unknown>)[row.value];
            cells.push(entry === undefined || entry === null ? "-98" : Array.isArray(entry) ? entry.join(";") : String(entry));
          }
        }
      } else if (skipped.has(q.id)) {
        cells.push("-99");
      } else {
        const raw = answerById.get(q.id);
        if (raw === undefined || raw === null || raw === "") {
          cells.push("-98");
        } else if (q.type === "MULTIPLE_CHOICE" || q.type === "DROPDOWN") {
          const idx = q.options
            .toSorted((a, b) => a.order - b.order)
            .findIndex((o) => o.value === String(raw));
          cells.push(idx >= 0 ? String(idx + 1) : String(raw));
        } else {
          cells.push(Array.isArray(raw) ? raw.join(";") : String(raw));
        }
      }
    }
    return [...meta, ...cells];
  });

  return toCsv([headers, ...rows]);
}
