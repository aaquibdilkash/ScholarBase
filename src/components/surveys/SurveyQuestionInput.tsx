"use client";
import { Select } from "@/components/ui/Select";

import {
  MAX_SURVEY_ANSWER_SHORT,
  MAX_SURVEY_ANSWER_LONG,
} from "@/lib/constants";

/**
 * Auto-grow fallback for engines without `field-sizing: content`, which is what
 * `.sb-autogrow` uses. jsdom has no global `CSS`, hence the typeof check.
 */
function resizeTextarea(el: HTMLTextAreaElement): void {
  if (typeof CSS !== "undefined" && CSS.supports("field-sizing", "content")) return;
  el.style.height = "auto";
  el.style.height = `${el.scrollHeight}px`;
}

type QuestionOption = {
  id?: string;
  value: string;
  label: string;
  order: number;
};

type QuestionShape = {
  id: string;
  type: string;
  required: boolean;
  minValue?: number | null;
  maxValue?: number | null;
  columnLabels?: string[] | null;
  matrixMode?: "SINGLE" | "MULTIPLE";
  options: QuestionOption[];
};

/**
 * Single source of truth for rendering a survey question's answer field.
 * Used by BOTH the live response form and the builder preview so they can
 * never drift apart — editing a question's visuals here updates both.
 */
export function SurveyQuestionInput({
  question,
  value,
  options,
  namePrefix = "q",
  onChange,
  onCheckboxChange,
  onMatrixChange,
}: {
  question: QuestionShape;
  value: string;
  options?: QuestionOption[];
  namePrefix?: string;
  onChange: (value: string) => void;
  onCheckboxChange: (optionValue: string, checked: boolean) => void;
  onMatrixChange: (rowValue: string, columnIndex: number, checked: boolean) => void;
}) {
  const orderedOptions = options ?? question.options;

  switch (question.type) {
    case "SHORT_TEXT":
      // Auto-resizing single-line answer: grows as the user types and scrolls
      // vertically past max-h so long answers can always be reviewed.
      return (
        <div className="min-w-0">
          <textarea
            rows={1}
            value={value}
            onChange={(e) => {
              onChange(e.target.value);
              resizeTextarea(e.target);
            }}
            className="sb-textarea sb-autogrow max-h-32 min-w-0 w-full resize-none overflow-x-auto overflow-y-auto whitespace-pre-wrap wrap-break-word"
            placeholder="Your answer..."
            required={question.required}
            maxLength={MAX_SURVEY_ANSWER_SHORT}
          />
          <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            {value.length}/{MAX_SURVEY_ANSWER_SHORT} characters
          </div>
        </div>
      );

    case "LONG_TEXT":
      return (
        <div>
          <textarea
            value={value}
            onChange={(e) => onChange(e.target.value)}
            rows={4}
            className="sb-textarea resize-y"
            placeholder="Your detailed answer..."
            required={question.required}
            maxLength={MAX_SURVEY_ANSWER_LONG}
          />
          <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            {value.length}/{MAX_SURVEY_ANSWER_LONG} characters
          </div>
        </div>
      );

    case "MULTIPLE_CHOICE": {
      const isOtherOpt = (opt: QuestionOption) =>
        opt.value.startsWith("other_") || opt.label.toLowerCase().startsWith("other");
      const otherOpt = orderedOptions.find(isOtherOpt);
      const isOtherCustomValue =
        Boolean(otherOpt) &&
        value !== "" &&
        !orderedOptions.some((o) => o.value === value);
      const selectedOtherValue = isOtherCustomValue ? value.replace(/^Other:\s*/i, "") : "";
      return (
        <div className="space-y-2">
          {orderedOptions.map((opt) => {
            const checked = value === opt.value || (isOtherOpt(opt) && isOtherCustomValue);
            return (
              <div key={opt.id ?? opt.value}>
                <label
                  className={`flex cursor-pointer items-center gap-3 rounded-xl border p-3 transition hover:border-blue-200 hover:bg-blue-50/50 dark:hover:border-blue-400/30 dark:hover:bg-blue-900/20 ${
                    checked
                      ? "border-blue-500 bg-blue-50 dark:bg-blue-900/30 dark:border-blue-400/50"
                      : "border-slate-200 dark:border-slate-700"
                  }`}
                >
                  <input
                    type="radio"
                    name={`${namePrefix}_${question.id}`}
                    value={opt.value}
                    checked={checked}
                    onChange={(e) => onChange(e.target.value)}
                    className="h-4 w-4 text-blue-600 focus:ring-blue-500"
                    required={question.required && !isOtherCustomValue}
                  />
                  <span className="wrap-break-word text-sm font-medium text-slate-700 dark:text-slate-300">
                    {opt.label}
                  </span>
                </label>
                {isOtherOpt(opt) && checked && (
                  <input
                    type="text"
                    value={selectedOtherValue}
                    onChange={(e) => {
                      const typed = e.target.value;
                      onChange(typed ? `Other: ${typed}` : opt.value);
                    }}
                    placeholder="Please specify your answer..."
                    maxLength={MAX_SURVEY_ANSWER_SHORT}
                    className="sb-input mt-2 w-full text-sm"
                    autoFocus
                  />
                )}
              </div>
            );
          })}
        </div>
      );
    }

    case "CHECKBOXES": {
      const isOtherOpt = (opt: QuestionOption) =>
        opt.value.startsWith("other_") || opt.label.toLowerCase().startsWith("other");
      let currentValues: string[] = [];
      try {
        currentValues = value ? (JSON.parse(value) as string[]) : [];
      } catch {
        currentValues = [];
      }
      const otherEntry = currentValues.find((v) => v.startsWith("Other: "));
      return (
        <div className="space-y-2">
          {orderedOptions.map((opt) => {
            const isOther = isOtherOpt(opt);
            const checked = currentValues.includes(opt.value) || (isOther && Boolean(otherEntry));
            return (
              <div key={opt.id ?? opt.value}>
                <label
                  className={`flex cursor-pointer items-center gap-3 rounded-xl border p-3 transition hover:border-blue-200 hover:bg-blue-50/50 dark:hover:border-blue-400/30 dark:hover:bg-blue-900/20 ${
                    checked
                      ? "border-blue-500 bg-blue-50 dark:bg-blue-900/30 dark:border-blue-400/50"
                      : "border-slate-200 dark:border-slate-700"
                  }`}
                >
                  <input
                    type="checkbox"
                    value={opt.value}
                    checked={checked}
                    onChange={(e) => {
                      if (isOther && !e.target.checked && otherEntry) {
                        const filtered = currentValues.filter((v) => v !== opt.value && v !== otherEntry);
                        onChange(JSON.stringify(filtered));
                        return;
                      }
                      onCheckboxChange(opt.value, e.target.checked);
                    }}
                    className="h-4 w-4 rounded text-blue-600 focus:ring-blue-500"
                  />
                  <span className="wrap-break-word text-sm font-medium text-slate-700 dark:text-slate-300">
                    {opt.label}
                  </span>
                </label>
                {isOther && checked && (
                  <input
                    type="text"
                    value={otherEntry ? otherEntry.replace(/^Other:\s*/i, "") : ""}
                    onChange={(e) => {
                      const typed = e.target.value;
                      const withoutOther = currentValues.filter(
                        (v) => v !== opt.value && !v.startsWith("Other: "),
                      );
                      withoutOther.push(typed ? `Other: ${typed}` : opt.value);
                      onChange(JSON.stringify(withoutOther));
                    }}
                    placeholder="Please specify your answer..."
                    maxLength={MAX_SURVEY_ANSWER_SHORT}
                    className="sb-input mt-2 w-full text-sm"
                  />
                )}
              </div>
            );
          })}
        </div>
      );
    }
case "DROPDOWN":
      return (
        <Select
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className="sb-select"
          required={question.required}
        >
          <option value="">Select an option...</option>
          {orderedOptions.map((opt) => (
            <option key={opt.id ?? opt.value} value={opt.value}>
              {opt.label}
            </option>
          ))}
        </Select>
      );

    case "MATRIX_LIKERT": {
      const columns = question.columnLabels ?? [];
      let current: Record<string, number | number[]> = {};
      if (value) {
        try {
          current = JSON.parse(value) as Record<string, number | number[]>;
        } catch {
          current = {};
        }
      }
      const isMultiple = question.matrixMode === "MULTIPLE";
      return (
        <div className="min-w-0 overflow-x-auto">
          <table className="w-full min-w-[32rem] border-collapse text-sm">
            <thead>
              <tr>
                <th className="w-2/5 pb-2 text-left font-semibold text-slate-600 dark:text-slate-300" />
                {columns.map((col, ci) => (
                  <th
                    key={ci}
                    className="px-1 pb-2 text-center text-xs font-semibold text-slate-600 dark:text-slate-300"
                  >
                    {col}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {orderedOptions.map((row) => (
                <tr
                  key={row.id ?? row.value}
                  className="border-t border-slate-100 dark:border-slate-700"
                >
                  <td className="py-2 pr-2 wrap-break-word text-sm font-medium text-slate-700 dark:text-slate-300">
                    {row.label}
                  </td>
                  {columns.map((_, ci) => (
                    <td key={ci} className="px-1 py-2 text-center">
                      <input
                        type={isMultiple ? "checkbox" : "radio"}
                        name={`${namePrefix}_${question.id}_r_${row.id ?? row.value}`}
                        checked={isMultiple
                          ? (Array.isArray(current[row.value])
                              ? (current[row.value] as number[])
                              : []
                            ).includes(ci + 1)
                          : current[row.value] === ci + 1}
                        onChange={(event) => onMatrixChange(row.value, ci + 1, event.target.checked)}
                        className="h-4 w-4 text-indigo-600 focus:ring-indigo-500"
                      />
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
    }

    case "INFO_BLOCK":
      return null;

    case "NUMBER":
      return (
        <div>
          <input
            type="number"
            value={value}
            min={question.minValue ?? undefined}
            max={question.maxValue ?? undefined}
            onChange={(e) => onChange(e.target.value)}
            className="sb-input w-full sm:max-w-xs"
            placeholder="Enter a number..."
            required={question.required}
          />
          {(question.minValue !== null && question.minValue !== undefined) ||
          (question.maxValue !== null && question.maxValue !== undefined) ? (
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              {question.minValue !== null && question.minValue !== undefined
                ? `Min: ${question.minValue}`
                : ""}
              {question.minValue !== null &&
              question.minValue !== undefined &&
              question.maxValue !== null &&
              question.maxValue !== undefined
                ? " · "
                : ""}
              {question.maxValue !== null && question.maxValue !== undefined
                ? `Max: ${question.maxValue}`
                : ""}
            </p>
          ) : null}
        </div>
      );

    case "SLIDER": {
      const min = question.minValue ?? 0;
      const max = question.maxValue ?? 100;
      const numeric = value !== "" ? Number(value) : Math.round((min + max) / 2);
      return (
        <div className="space-y-2 py-2">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500 dark:text-slate-400">
            <span>{min}</span>
            <span className="rounded-md bg-blue-50 px-2.5 py-0.5 text-sm font-bold text-blue-700 dark:bg-blue-900/40 dark:text-blue-300">
              {value === "" ? "Slide to select" : numeric}
            </span>
            <span>{max}</span>
          </div>
          <input
            type="range"
            min={min}
            max={max}
            value={Number.isFinite(numeric) ? numeric : min}
            onChange={(e) => onChange(e.target.value)}
            className="h-2 w-full cursor-pointer appearance-none rounded-lg bg-slate-200 accent-blue-600 dark:bg-slate-700"
            required={question.required}
          />
        </div>
      );
    }

    case "RANKING": {
      let currentOrder: string[] = [];
      try {
        const parsed = value ? JSON.parse(value) : null;
        if (Array.isArray(parsed) && parsed.length > 0) {
          currentOrder = parsed.map(String);
        }
      } catch {
        currentOrder = [];
      }
      const optionByValue = new Map(orderedOptions.map((o) => [o.value, o]));
      const fallbackOrder = orderedOptions.map((o) => o.value);
      const validSaved = currentOrder.filter((v) => optionByValue.has(v));
      const missing = fallbackOrder.filter((v) => !validSaved.includes(v));
      const activeOrder = [...validSaved, ...missing];

      const moveItem = (idx: number, delta: number) => {
        const target = idx + delta;
        if (target < 0 || target >= activeOrder.length) return;
        const next = [...activeOrder];
        [next[idx], next[target]] = [next[target], next[idx]];
        onChange(JSON.stringify(next));
      };

      return (
        <div className="space-y-2">
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Use the arrows to rank from most preferred (1) to least preferred ({activeOrder.length}).
          </p>
          {activeOrder.map((val, idx) => {
            const opt = optionByValue.get(val);
            if (!opt) return null;
            return (
              <div
                key={val}
                className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2.5 dark:border-slate-700 dark:bg-slate-900"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-blue-100 text-xs font-bold text-blue-700 dark:bg-blue-900/40 dark:text-blue-300">
                    {idx + 1}
                  </span>
                  <span className="wrap-break-word text-sm font-medium text-slate-800 dark:text-slate-200">
                    {opt.label}
                  </span>
                </div>
                <div className="flex shrink-0 items-center gap-1">
                  <button
                    type="button"
                    onClick={() => moveItem(idx, -1)}
                    disabled={idx === 0}
                    aria-label={`Move ${opt.label} up`}
                    className="rounded-md border border-slate-200 px-2 py-1 text-xs font-semibold text-slate-600 hover:bg-slate-100 disabled:opacity-40 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                  >
                    ↑
                  </button>
                  <button
                    type="button"
                    onClick={() => moveItem(idx, 1)}
                    disabled={idx === activeOrder.length - 1}
                    aria-label={`Move ${opt.label} down`}
                    className="rounded-md border border-slate-200 px-2 py-1 text-xs font-semibold text-slate-600 hover:bg-slate-100 disabled:opacity-40 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                  >
                    ↓
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      );
    }

    case "CONSTANT_SUM": {
      const targetTotal = question.maxValue ?? 100;
      let allocations: Record<string, number> = {};
      if (value) {
        try {
          allocations = JSON.parse(value) as Record<string, number>;
        } catch {
          allocations = {};
        }
      }
      const total = orderedOptions.reduce(
        (sum, opt) => sum + (Number.isFinite(Number(allocations[opt.value])) ? Number(allocations[opt.value]) : 0),
        0,
      );
      const remaining = targetTotal - total;

      return (
        <div className="space-y-2">
          {orderedOptions.map((opt) => (
            <div
              key={opt.id ?? opt.value}
              className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 px-3 py-2 dark:border-slate-700"
            >
              <span className="wrap-break-word text-sm font-medium text-slate-700 dark:text-slate-300">
                {opt.label}
              </span>
              <input
                type="number"
                min={0}
                max={targetTotal}
                value={allocations[opt.value] ?? ""}
                onChange={(e) => {
                  const next = { ...allocations };
                  const raw = e.target.value;
                  if (raw === "") {
                    delete next[opt.value];
                  } else {
                    next[opt.value] = Math.max(0, Number(raw));
                  }
                  onChange(JSON.stringify(next));
                }}
                className="sb-input w-24 text-right"
                placeholder="0"
              />
            </div>
          ))}
          <div
            className={`text-xs font-semibold ${
              remaining === 0
                ? "text-emerald-600 dark:text-emerald-400"
                : remaining < 0
                  ? "text-red-600 dark:text-red-400"
                  : "text-amber-600 dark:text-amber-400"
            }`}
          >
            Total: {total} / {targetTotal}{" "}
            {remaining === 0
              ? "✓"
              : remaining > 0
                ? `(${remaining} remaining)`
                : `(${Math.abs(remaining)} over limit)`}
          </div>
        </div>
      );
    }

    case "RATING":
      return (
        <div className="flex gap-2">
          {[1, 2, 3, 4, 5].map((star) => (
            <button
              key={star}
              type="button"
              onClick={() => onChange(String(star))}
              className={`h-10 w-10 rounded-full text-lg font-bold transition ${
                parseInt(value || "0", 10) >= star
                  ? "bg-amber-400 text-white dark:bg-amber-500"
                  : "bg-slate-100 text-slate-400 hover:bg-amber-100 dark:bg-slate-800 dark:text-slate-500 dark:hover:bg-amber-400/10"
              }`}
            >
              {star}
            </button>
          ))}
        </div>
      );
case "LINEAR_SCALE": {
      const min = question.minValue ?? 1;
      // Linear-scale questions use 1–10 by default in the builder. Keep the
      // respondent UI aligned for older questions whose bounds were stored as
      // null before these fields were introduced.
      const max = question.maxValue ?? 10;
      const labels: string[] = [];
      for (let i = min; i <= max; i++) labels.push(String(i));
      return (
        <div className="flex items-center gap-1">
          {labels.map((val) => (
            <button
              key={val}
              type="button"
              onClick={() => onChange(val)}
              className={`h-10 w-10 rounded-lg text-sm font-semibold transition ${
                value === val
                  ? "bg-blue-600 text-white dark:bg-blue-500"
                  : "bg-slate-100 text-slate-600 hover:bg-blue-100 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-blue-900/40"
              }`}
            >
              {val}
            </button>
          ))}
          <span className="ml-2 text-xs text-slate-500 dark:text-slate-400">
            ({min} - {max})
          </span>
        </div>
      );
    }

    case "LIKERT_SCALE":
      return (
        <div className="space-y-2">
          {orderedOptions.map((opt) => (
            <label
              key={opt.id ?? opt.value}
              className={`flex cursor-pointer items-center gap-3 rounded-xl border p-3 transition hover:border-indigo-200 hover:bg-indigo-50/50 dark:hover:border-indigo-400/30 dark:hover:bg-indigo-900/20 ${
                value === opt.value
                  ? "border-indigo-500 bg-indigo-50 dark:bg-indigo-900/30 dark:border-indigo-400/50"
                  : "border-slate-200 dark:border-slate-700"
              }`}
            >
              <input
                type="radio"
                name={`${namePrefix}_${question.id}`}
                value={opt.value}
                checked={value === opt.value}
                onChange={(e) => onChange(e.target.value)}
                className="h-4 w-4 text-indigo-600 focus:ring-indigo-500"
                required={question.required}
              />
              <span className="wrap-break-word text-sm font-medium text-slate-700 dark:text-slate-300">
                {opt.label}
              </span>
            </label>
          ))}
        </div>
      );

    case "DATE":
      return (
        <input
          type="date"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className="sb-input"
          required={question.required}
        />
      );

    default:
      return (
        <div className="min-w-0">
          <textarea
            rows={1}
            value={value}
            onChange={(e) => {
              onChange(e.target.value);
              resizeTextarea(e.target);
            }}
            className="sb-textarea sb-autogrow max-h-32 min-w-0 w-full resize-none overflow-x-auto overflow-y-auto whitespace-pre-wrap wrap-break-word"
            placeholder="Your answer..."
            maxLength={MAX_SURVEY_ANSWER_SHORT}
          />
          <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            {value.length}/{MAX_SURVEY_ANSWER_SHORT} characters
          </div>
        </div>
      );
  }
}
