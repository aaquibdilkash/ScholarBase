"use client";
import { Select } from "@/components/ui/Select";

import { useEffect, useState } from "react";
import { X, ChevronDown, ChevronUp, Trash2, GripVertical } from "lucide-react";
import type { QuestionOption, Question, SkipRule, BlockInput } from "@/types/survey";
import { InfoTooltip } from "@/components/ui/InfoTooltip";
import { ConfirmationModal } from "@/components/ui/ConfirmationModal";
import {
  MAX_SURVEY_QUESTION_TITLE,
  MAX_SURVEY_QUESTION_OPTION,
  MAX_MATRIX_COLUMNS,
  MAX_SURVEY_LINEAR_SCALE_VALUE,
} from "@/lib/constants";
import {
  SURVEY_QUESTION_TITLE_TIP,
  SURVEY_QUESTION_TYPE_TIP,
  SURVEY_QUESTION_REQUIRED_TIP,
  SURVEY_QUESTION_MIN_TIP,
  SURVEY_QUESTION_MAX_TIP,
  SURVEY_QUESTION_OPTION_TIP,
} from "@/constants/tooltips";

export const QUESTION_TYPES = [
  { value: "SHORT_TEXT", label: "Short Text" },
  { value: "LONG_TEXT", label: "Long Text" },
  { value: "MULTIPLE_CHOICE", label: "Multiple Choice" },
  { value: "CHECKBOXES", label: "Checkboxes" },
  { value: "DROPDOWN", label: "Dropdown" },
  { value: "RATING", label: "Rating (1-5)" },
  { value: "LINEAR_SCALE", label: "Linear Scale" },
  { value: "SLIDER", label: "Slider (0-100 VAS)" },
  { value: "NUMBER", label: "Number" },
  { value: "RANKING", label: "Ranking (Order)" },
  { value: "CONSTANT_SUM", label: "Constant Sum (100 pts)" },
  { value: "DATE", label: "Date" },
  { value: "LIKERT_SCALE", label: "Likert Scale" },
  { value: "MATRIX_LIKERT", label: "Matrix / Grid (Likert)" },
  { value: "INFO_BLOCK", label: "Info / Vignette Stimulus" },
];

const CHOICE_TYPES = ["MULTIPLE_CHOICE", "CHECKBOXES", "DROPDOWN"];
const SHUFFLEABLE_TYPES = [...CHOICE_TYPES, "LIKERT_SCALE", "RANKING", "MATRIX_LIKERT"];

export const LIKERT_OPTIONS: Record<number, string[]> = {
  3: ["Disagree", "Neutral", "Agree"],
  5: ["Strongly Disagree", "Disagree", "Neutral", "Agree", "Strongly Agree"],
  7: [
    "Strongly Disagree",
    "Disagree",
    "Slightly Disagree",
    "Neutral",
    "Slightly Agree",
    "Agree",
    "Strongly Agree",
  ],
};

const DEFAULT_MATRIX_COLUMNS = LIKERT_OPTIONS[3];

function isDefaultMatrixColumns(labels: string[] | null | undefined) {
  return Object.values(LIKERT_OPTIONS).some(
    (defaults) => JSON.stringify(defaults) === JSON.stringify(labels ?? []),
  );
}

function isDefaultCheckboxGridColumns(labels: string[] | null | undefined) {
  return (labels ?? []).every((label, index) => label === `Option ${index + 1}`);
}

export function generateId() {
  return Math.random().toString(36).substring(2, 9);
}

export function QuestionEditor({
  question,
  index,
  allQuestions = [],
  blocks = [],
  isFirstInSection = false,
  isLastInSection = false,
  isDragging = false,
  shouldExpand = false,
  onChange,
  onDelete,
  onMoveUp,
  onMoveDown,
  onMoveToSection,
  onDragHandlePointerDown,
}: {
  question: Question;
  index: number;
  allQuestions?: Question[];
  blocks?: BlockInput[];
  /**
   * Section-boundary flags come from the structure module. An arrow at a
   * section edge crosses into the neighbouring section instead of stopping.
   */
  isFirstInSection?: boolean;
  isLastInSection?: boolean;
  isDragging?: boolean;
  /** Expands this card after it is moved to another section. */
  shouldExpand?: boolean;
  onChange: (q: Question) => void;
  onDelete: () => void;
  onMoveUp: () => void;
  onMoveDown: () => void;
  /** Reassign to another section (null = General). Relocates the question. */
  onMoveToSection: (blockId: string | null) => void;
  onDragHandlePointerDown: (event: React.PointerEvent<HTMLElement>) => void;
}) {
  const needsOptions = [...CHOICE_TYPES, "MATRIX_LIKERT", "RANKING", "CONSTANT_SUM"].includes(
    question.type,
  );
  const isLikert = question.type === "LIKERT_SCALE";
  const isLinearScale = question.type === "LINEAR_SCALE";
  const isMatrix = question.type === "MATRIX_LIKERT";
  const supportsShuffle = SHUFFLEABLE_TYPES.includes(question.type);
  const laterQuestions = allQuestions.filter((q) => q.order > question.order);
  const canHaveSkipLogic = CHOICE_TYPES.includes(question.type);
  const canAddOther =
    (question.type === "MULTIPLE_CHOICE" || question.type === "CHECKBOXES") &&
    !question.options.some((o) => o.label.toLowerCase().startsWith("other"));
  const canBeAttentionCheck =
    CHOICE_TYPES.includes(question.type) || question.type === "LIKERT_SCALE";
  const [isCollapsed, setIsCollapsed] = useState(false);
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [linearScaleError, setLinearScaleError] = useState("");
  const [showOptionDeleteModal, setShowOptionDeleteModal] = useState<{
    isOpen: boolean;
    optIndex: number | null;
  }>({ isOpen: false, optIndex: null });

  useEffect(() => {
    if (shouldExpand) setIsCollapsed(false);
  }, [shouldExpand]);

  const handleLikertScaleChange = (size: number) => {
    const labels = LIKERT_OPTIONS[size];
    const options = labels.map((label, i) => ({
      value: `likert_${i + 1}`,
      label,
      order: i,
    }));
    onChange({ ...question, minValue: 1, maxValue: size, options });
  };

  const addOption = () => {
    const opt: QuestionOption = {
      value: `opt_${generateId()}`,
      label: `Option ${question.options.length + 1}`,
      order: question.options.length,
    };
    onChange({ ...question, options: [...question.options, opt] });
  };

  const updateOption = (optIndex: number, label: string) => {
    const opts = question.options.map((o, i) =>
      i === optIndex ? { ...o, label } : o,
    );
    onChange({ ...question, options: opts });
  };

  const removeOption = (optIndex: number) => {
    onChange({
      ...question,
      options: question.options.filter((_, i) => i !== optIndex),
    });
  };

  const handleMatrixModeChange = (nextMode: "SINGLE" | "MULTIPLE") => {
    const currentLabels = question.columnLabels ?? [];
    const shouldReplace =
      (nextMode === "MULTIPLE" && isDefaultMatrixColumns(currentLabels)) ||
      (nextMode === "SINGLE" && isDefaultCheckboxGridColumns(currentLabels));

    onChange({
      ...question,
      matrixMode: nextMode,
      columnLabels: shouldReplace
        ? nextMode === "MULTIPLE"
          ? currentLabels.map((_, index) => `Option ${index + 1}`)
          : DEFAULT_MATRIX_COLUMNS
        : question.columnLabels,
    });
  };

  return (
    <>
    <div
      className={`rounded-xl border border-slate-200 bg-white p-3 shadow-sm dark:border-slate-700 dark:bg-slate-800/30 sm:p-5 ${
        isDragging ? "opacity-40" : ""
      }`}
    >
      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex min-w-0 items-center gap-2">
          <button
            type="button"
            onPointerDown={onDragHandlePointerDown}
            className="touch-none cursor-grab rounded p-0.5 text-slate-400 hover:text-slate-700 active:cursor-grabbing"
            title="Drag to move this question"
            aria-label="Drag to move this question"
          >
            <GripVertical className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => setIsCollapsed(!isCollapsed)}
            className="rounded p-0.5 text-slate-500 hover:text-slate-700"
            aria-label={isCollapsed ? "Expand question" : "Collapse question"}
          >
            {isCollapsed ? <ChevronDown className="h-4 w-4" /> : <ChevronUp className="h-4 w-4" />}
          </button>
          <span className="text-sm font-semibold text-slate-500 dark:text-slate-400">
            Question settings · #{index + 1}
          </span>
        </div>
        <div className="flex min-w-0 flex-col gap-2 sm:flex-row sm:items-center sm:gap-3">
          {blocks.length > 0 && (
            <Select
              value={question.blockId ?? ""}
              onChange={(e) => onMoveToSection(e.target.value || null)}
              containerClassName="min-w-0 w-full sm:max-w-40"
              className="sb-select text-xs pr-10!"
              aria-label="Assign question to a section"
            >
              <option value="">No section</option>
              {blocks.map((b) => (
                <option key={b.id} value={b.id}>
                                  {b.title}
                </option>
              ))}
            </Select>
          )}
          <div className="flex w-full justify-end gap-3 sm:w-auto">
            <button
              type="button"
              onClick={onMoveUp}
              disabled={isFirstInSection}
              title={
                isFirstInSection
                  ? "Move into the previous section"
                  : "Move question up"
              }
              aria-label="Move question up"
              className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-slate-600 hover:text-slate-800 disabled:cursor-not-allowed disabled:opacity-40"
            >
              ▲
            </button>
            <button
              type="button"
              onClick={onMoveDown}
              disabled={isLastInSection}
              title={
                isLastInSection
                  ? "Move into the next section"
                  : "Move question down"
              }
              aria-label="Move question down"
              className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-slate-600 hover:text-slate-800 disabled:cursor-not-allowed disabled:opacity-40"
            >
              ▼
            </button>
            <button
              type="button"
              onClick={() => setShowDeleteModal(true)}
              className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-red-500 hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-950/30"
              title="Delete question"
              aria-label="Delete question"
            >
              <Trash2 className="h-4 w-4" />
            </button>
          </div>
        </div>
      </div>

      {/* Question body - collapsible */}
      {!isCollapsed && (
      <div className="space-y-4">
        <div>
          <label className="mb-1 block text-sm font-semibold text-slate-700 dark:text-slate-300 inline-flex items-center gap-1.5">
            Question Title
            <InfoTooltip message={SURVEY_QUESTION_TITLE_TIP} />
          </label>
          <input
            type="text"
            value={question.title}
            onChange={(e) => onChange({ ...question, title: e.target.value })}
            className="w-full rounded-xl border border-slate-200 px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 dark:bg-slate-700 dark:border-slate-600 dark:text-white"
            placeholder="Enter your question"
            required
            maxLength={MAX_SURVEY_QUESTION_TITLE}
          />
          <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            {question.title.length}/{MAX_SURVEY_QUESTION_TITLE} characters
          </div>
          <div className="mt-3">
            <label className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-300">
              Question Image URL (optional)
            </label>
            <input
              type="url"
              value={question.imageUrl ?? ""}
              onChange={(e) =>
                onChange({ ...question, imageUrl: e.target.value || null })
              }
              placeholder="https://example.com/stimulus-image.png"
              className="sb-input w-full text-xs"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-sm font-semibold text-slate-700 dark:text-slate-300 inline-flex items-center gap-1.5">
              Question Type
              <InfoTooltip message={SURVEY_QUESTION_TYPE_TIP} />
            </label>
            <Select
              value={question.type}
              onChange={(e) => {
                const newType = e.target.value;
                const oldType = question.type;

                // Save current type's data before switching
                const currentTypeData = question.typeData || {};
                const newTypeData = {
                  ...currentTypeData,
                  [oldType]: {
                    options: question.options,
                    minValue: question.minValue ?? undefined,
                    maxValue: question.maxValue ?? undefined,
                    columnLabels: question.columnLabels ?? undefined,
                  },
                };

                // Check if we have saved data for the new type
                const savedData = currentTypeData[newType];

                const needsReset = ![
                  "MULTIPLE_CHOICE",
                  "CHECKBOXES",
                  "DROPDOWN",
                  "LIKERT_SCALE",
                  "MATRIX_LIKERT",
                ].includes(newType);

                // Restore saved data or use defaults
                const restoredOptions = savedData?.options?.length
                  ? savedData.options
                  : needsReset
                    ? []
                    : newType === "LIKERT_SCALE"
                      ? LIKERT_OPTIONS[5].map((l, i) => ({
                          value: `likert_${i + 1}`,
                          label: l,
                          order: i,
                        }))
                      : newType === "MATRIX_LIKERT"
                        ? ["Row 1", "Row 2", "Row 3"].map((l, i) => ({
                            value: `row_${i + 1}`,
                            label: l,
                            order: i,
                          }))
                        : [{ value: "opt_1", label: "Option 1", order: 0 }];

                onChange({
                  ...question,
                  type: newType,
                  options: restoredOptions,
                  typeData: newTypeData,
                  columnLabels:
                    savedData?.columnLabels ??
                    (newType === "MATRIX_LIKERT"
                      ? question.columnLabels ?? DEFAULT_MATRIX_COLUMNS
                      : null),
                  minValue: savedData?.minValue ?? (newType === "LIKERT_SCALE" ? 1 : question.minValue),
                  maxValue: savedData?.maxValue ?? (newType === "LIKERT_SCALE" ? 5 : question.maxValue),
                  // Changing type invalidates any configured skip logic.
                  skipLogic: CHOICE_TYPES.includes(newType)
                    ? question.skipLogic
                    : null,
                });
              }}
              containerClassName="min-w-0 w-full"
              className="sb-select pr-10!"
            >
              {QUESTION_TYPES.map((t) => (
                <option key={t.value} value={t.value}>
                  {t.label}
                </option>
              ))}
            </Select>
          </div>

          <div className="flex min-h-10 items-start sm:items-end">
            <label className="flex min-w-0 cursor-pointer items-center gap-2 leading-5">
              <input
                type="checkbox"
                checked={question.required}
                onChange={(e) =>
                  onChange({ ...question, required: e.target.checked })
                }
                className="rounded border-slate-300 text-blue-600 focus:ring-blue-500"
              />
              <span className="inline-flex min-w-0 items-center gap-1.5 text-sm font-semibold text-slate-700 dark:text-slate-300">
                Required
                <InfoTooltip message={SURVEY_QUESTION_REQUIRED_TIP} />
              </span>
            </label>
          </div>
        </div>

        {isLinearScale && (
          <div className="grid grid-cols-2 gap-4">
             <div>
               <label className="mb-1 block text-sm font-semibold text-slate-700 inline-flex items-center gap-1.5">
                 Min Value
                 <InfoTooltip message={SURVEY_QUESTION_MIN_TIP} />
               </label>
              <input
                type="number"
                value={question.minValue ?? 1}
                onChange={(e) =>
                  onChange({
                    ...question,
                    minValue: Math.min(
                      MAX_SURVEY_LINEAR_SCALE_VALUE,
                      Math.max(1, parseInt(e.target.value, 10) || 1),
                    ),
                  })
                }
                className="w-full rounded-xl border border-slate-200 px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                min={1}
                max={MAX_SURVEY_LINEAR_SCALE_VALUE}
              />
            </div>
             <div>
               <label className="mb-1 block text-sm font-semibold text-slate-700 inline-flex items-center gap-1.5">
                 Max Value (up to {MAX_SURVEY_LINEAR_SCALE_VALUE})
                 <InfoTooltip message={SURVEY_QUESTION_MAX_TIP} />
               </label>
              <input
                type="number"
                value={question.maxValue ?? 10}
                onChange={(e) => {
                  const parsed = parseInt(e.target.value, 10);
                  if (parsed > MAX_SURVEY_LINEAR_SCALE_VALUE) {
                    setLinearScaleError(
                      `The maximum allowed value is ${MAX_SURVEY_LINEAR_SCALE_VALUE}.`,
                    );
                    return;
                  }
                  setLinearScaleError("");
                  onChange({
                    ...question,
                    maxValue: Math.max(1, parsed || 10),
                  });
                }}
                className="w-full rounded-xl border border-slate-200 px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                min={1}
                max={MAX_SURVEY_LINEAR_SCALE_VALUE}
              />
              <p className="mt-1 text-xs text-slate-500">
                Enter a value from 1 to {MAX_SURVEY_LINEAR_SCALE_VALUE}.
              </p>
              {linearScaleError && (
                <p className="mt-1 text-xs font-medium text-red-600" role="alert">
                  {linearScaleError}
                </p>
              )}
            </div>
          </div>
        )}

        {isLikert && (
          <div>
            <label className="mb-2 block text-sm font-semibold text-slate-700">
              Scale Size
            </label>
            <p className="mb-3 text-xs text-slate-500">
              Select the number of points for the Likert scale. The options will
              be auto-generated with standard labels.
            </p>
            <div className="flex gap-2">
              {[3, 5, 7].map((size) => (
                <button
                  key={size}
                  type="button"
                  onClick={() => handleLikertScaleChange(size)}
                  className={`flex-1 rounded-xl border-2 p-3 text-center transition ${
                    question.maxValue === size
                      ? "border-blue-500 bg-blue-50 dark:bg-blue-500/10 dark:border-blue-500/50"
                      : "border-slate-200 hover:border-slate-300 dark:border-slate-700 dark:hover:border-slate-600"
                  }`}
                >
                  <span className="block text-sm font-bold text-slate-800 dark:text-slate-100">
                    {size}-Point
                  </span>
                  <span className="mt-1 block text-xs text-slate-500 dark:text-slate-400">
                    {LIKERT_OPTIONS[size][0]} ...{" "}
                    {LIKERT_OPTIONS[size][size - 1]}
                  </span>
                </button>
              ))}
            </div>
            {question.options.length > 0 && (
              <div className="mt-4 rounded-lg bg-slate-50 p-3 dark:bg-slate-800">
                <label className="mb-2 block text-xs font-semibold text-slate-600 dark:text-slate-300">
                  Preview Options:
                </label>
                <div className="space-y-1">
                  {question.options.map((opt, i) => (
                    <div
                      key={opt.value}
                      className="flex items-center gap-2 text-sm text-slate-700 dark:text-slate-200"
                    >
                      <span className="flex h-5 w-5 items-center justify-center rounded-full bg-blue-100 text-xs font-bold text-blue-700">
                        {i + 1}
                      </span>
                      {opt.label}
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

         {needsOptions && (
           <div>
             <label className="mb-2 block text-sm font-semibold text-slate-700 inline-flex items-center gap-1.5">
               {isMatrix ? "Rows" : "Options"}
               <InfoTooltip
                 message={
                   isMatrix
                     ? "Add each statement or item that appears as a row in the grid."
                     : SURVEY_QUESTION_OPTION_TIP
                 }
               />
             </label>
            <div className="space-y-2">
              {question.options.map((opt, optIndex) => (
                <div key={opt.value}>
                  <div className="flex min-w-0 items-center gap-2">
                  <input
                    type="text"
                    value={opt.label}
                    onChange={(e) => updateOption(optIndex, e.target.value)}
                    className="min-w-0 flex-1 rounded-lg border border-slate-200 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                    placeholder={isMatrix ? `Row ${optIndex + 1}` : `Option ${optIndex + 1}`}
                    required
                    maxLength={MAX_SURVEY_QUESTION_OPTION}
                  />
                  <button
                    type="button"
                    onClick={() => setShowOptionDeleteModal({ isOpen: true, optIndex })}
                    className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-red-400 hover:text-red-600"
                  >
                    <X className="h-5 w-5" />
                  </button>
                  </div>
                  <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                    {opt.label.length}/{MAX_SURVEY_QUESTION_OPTION} characters
                  </div>
                </div>
              ))}
            </div>
            <div className="mt-2 flex flex-wrap items-center gap-4">
              <button
                type="button"
                onClick={addOption}
                className="text-sm font-semibold text-blue-600 hover:text-blue-800"
              >
                {isMatrix ? "+ Add Row" : "+ Add Option"}
              </button>
              {canAddOther && (
                <button
                  type="button"
                  onClick={() =>
                    onChange({
                      ...question,
                      options: [
                        ...question.options,
                        {
                          value: `other_${generateId()}`,
                          label: "Other (please specify)",
                          order: question.options.length,
                        },
                      ],
                    })
                  }
                  className="text-sm font-semibold text-slate-600 hover:text-blue-700 dark:text-slate-400 dark:hover:text-blue-300"
                >
                  + Add &ldquo;Other (please specify)&rdquo;
                </button>
              )}
            </div>
          </div>
        )}

        {isMatrix && (
          <div>
            <label className="mb-1 block text-sm font-semibold text-slate-700 dark:text-slate-300">
              Selection mode
            </label>
            <Select
              value={question.matrixMode ?? "SINGLE"}
              onChange={(e) =>
                handleMatrixModeChange(e.target.value as "SINGLE" | "MULTIPLE")
              }
              containerClassName="mb-3 w-full sm:max-w-md"
              className="sb-select h-10 min-h-10 pr-10!"
              aria-label="Matrix selection mode"
            >
              <option value="SINGLE">Single choice per row</option>
              <option value="MULTIPLE">Checkbox grid — multiple per row</option>
            </Select>
            <p className="mb-3 text-xs text-slate-500 dark:text-slate-400">
              Use single choice for Likert scales such as Agree / Neutral. Use
              the checkbox grid only when several columns can apply to the same
              row.
            </p>
            <label className="mb-2 block text-sm font-semibold text-slate-700">
              {question.matrixMode === "MULTIPLE" ? "Grid columns" : "Columns (Likert points)"}
            </label>
            <p className="mb-2 text-xs text-slate-500">
              Each row above becomes a variable in the export; columns are the
              answer scale shared by all rows.
            </p>
            <div className="space-y-2">
              {(question.columnLabels ?? []).map((col, ci) => (
                <div key={ci} className="flex min-w-0 items-center gap-2">
                  <input
                    type="text"
                    value={col}
                    onChange={(e) => {
                      const next = [...(question.columnLabels ?? [])];
                      next[ci] = e.target.value;
                      onChange({ ...question, columnLabels: next });
                    }}
                    className="min-w-0 flex-1 rounded-lg border border-slate-200 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                    placeholder={`Column ${ci + 1}`}
                    required
                    maxLength={MAX_SURVEY_QUESTION_OPTION}
                  />
                  <button
                    type="button"
                    onClick={() =>
                      onChange({
                        ...question,
                        columnLabels: (question.columnLabels ?? []).filter(
                          (_, i) => i !== ci,
                        ),
                      })
                    }
                    className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-red-400 hover:text-red-600"
                  >
                    <X className="h-5 w-5" />
                  </button>
                </div>
              ))}
            </div>
            {(question.columnLabels ?? []).length < MAX_MATRIX_COLUMNS && (
              <button
                type="button"
                onClick={() =>
                  onChange({
                    ...question,
                    columnLabels: [
                      ...(question.columnLabels ?? []),
                      `Column ${(question.columnLabels ?? []).length + 1}`,
                    ],
                  })
                }
                className="mt-2 text-sm font-semibold text-blue-600 hover:text-blue-800"
              >
                + Add Column
              </button>
            )}
          </div>
        )}

        {supportsShuffle && (
          <label className="flex min-w-0 cursor-pointer items-center gap-2 leading-5">
            <input
              type="checkbox"
              checked={question.shuffleOptions === true}
              onChange={(e) =>
                onChange({ ...question, shuffleOptions: e.target.checked })
              }
              className="rounded border-slate-300 text-blue-600 focus:ring-blue-500"
            />
            <span className="min-w-0 text-sm font-semibold text-slate-700 dark:text-slate-300">
              {isMatrix ? "Randomize row order per respondent" : "Randomize option order per respondent"}
            </span>
            <InfoTooltip message="Prevents order bias: each respondent sees items in a different, reproducible order." />
          </label>
        )}
        {index > 0 && question.type !== "INFO_BLOCK" && (
          <p className="text-[11px] text-slate-500 dark:text-slate-400">
            Tip: Type <code>{"{{Q1}}"}</code> in the title to pipe a respondent&rsquo;s earlier answer.
          </p>
        )}

        {canBeAttentionCheck && (
          <div className="space-y-2 rounded-lg border border-slate-200/80 bg-slate-50/70 p-3 dark:border-slate-700 dark:bg-slate-800/50">
            <label className="flex min-w-0 cursor-pointer items-center gap-2 leading-5">
              <input
                type="checkbox"
                checked={question.isAttentionCheck === true}
                onChange={(e) =>
                  onChange({
                    ...question,
                    isAttentionCheck: e.target.checked,
                    attentionCheckAnswer: e.target.checked
                      ? question.attentionCheckAnswer ?? question.options[0]?.value ?? null
                      : null,
                  })
                }
                className="rounded border-slate-300 text-amber-600 focus:ring-amber-500"
              />
              <span className="min-w-0 text-sm font-semibold text-slate-700 dark:text-slate-300">
                Mark as Attention Check
              </span>
              <InfoTooltip message="Flags careless responses in Results when the respondent does not select the expected answer." />
            </label>
            {question.isAttentionCheck && question.options.length > 0 && (
              <div className="flex flex-wrap items-center gap-2 pt-1">
                <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                  Expected answer:
                </span>
                <Select
                  value={question.attentionCheckAnswer ?? ""}
                  onChange={(e) =>
                    onChange({
                      ...question,
                      attentionCheckAnswer: e.target.value || null,
                    })
                  }
                  containerClassName="min-w-0 w-full sm:max-w-52"
                  className="sb-select pr-10!"
                >
                  <option value="">select answer…</option>
                  {question.options.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </Select>
              </div>
            )}
          </div>
        )}

        {canHaveSkipLogic && (
          <div className="border-t border-slate-200 bg-transparent px-0 pb-0 pt-4 dark:border-slate-700 sm:rounded-lg sm:border sm:bg-slate-50 sm:p-3 sm:dark:bg-slate-800">
            <label className="mb-1 block text-sm font-semibold text-slate-700 inline-flex items-center gap-1.5 dark:text-slate-200">
              Skip Logic
              <InfoTooltip message="When this question's answer matches a rule, all questions up to the target are skipped for that respondent." />
            </label>
            <div className="space-y-2">
              {(question.skipLogic ?? []).map((rule, ri) => (
                <div key={ri} className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center">
                  <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">If</span>
                  <Select
                    value={rule.operator}
                    onChange={(e) => {
                      const next = [...(question.skipLogic ?? [])];
                      next[ri] = {
                        ...rule,
                        operator: e.target.value as SkipRule["operator"],
                      };
                      onChange({ ...question, skipLogic: next });
                    }}
                    containerClassName="min-w-0 w-full sm:max-w-36"
                    className="sb-select pr-10!"
                  >
                    <option value="equals">equals</option>
                    <option value="not_equals">does not equal</option>
                    {question.type === "CHECKBOXES" && (
                      <option value="includes">includes</option>
                    )}
                  </Select>
                  <Select
                    value={rule.value}
                    onChange={(e) => {
                      const next = [...(question.skipLogic ?? [])];
                      next[ri] = { ...rule, value: e.target.value };
                      onChange({ ...question, skipLogic: next });
                    }}
                    containerClassName="min-w-0 w-full sm:max-w-48"
                    className="sb-select pr-10!"
                  >
                    <option value="">choose option…</option>
                    {question.options.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </Select>
                  <Select
                    value={rule.action ?? "skip"}
                    onChange={(e) => {
                      const next = [...(question.skipLogic ?? [])];
                      next[ri] = {
                        ...rule,
                        action: e.target.value === "disqualify" ? "disqualify" : "skip",
                      };
                      onChange({ ...question, skipLogic: next });
                    }}
                    containerClassName="min-w-0 w-full sm:max-w-44"
                    className="sb-select pr-10!"
                  >
                    <option value="skip">skip to</option>
                    <option value="disqualify">disqualify (end)</option>
                  </Select>
                  {(rule.action ?? "skip") !== "disqualify" && (
                    <Select
                      value={String(rule.skipToOrder)}
                      onChange={(e) => {
                        const next = [...(question.skipLogic ?? [])];
                        next[ri] = {
                          ...rule,
                          skipToOrder: parseInt(e.target.value, 10),
                        };
                        onChange({ ...question, skipLogic: next });
                      }}
                      containerClassName="min-w-0 w-full sm:max-w-52"
                      className="sb-select pr-10!"
                    >
                      <option value="">choose question…</option>
                      {laterQuestions.map((q) => (
                        <option key={q.id} value={String(q.order)}>
                          Q{q.order + 1}: {q.title.slice(0, 40)}
                          {q.title.length > 40 ? "…" : ""}
                        </option>
                      ))}
                    </Select>
                  )}
                  <button
                    type="button"
                    onClick={() =>
                      onChange({
                        ...question,
                        skipLogic: (question.skipLogic ?? []).filter(
                          (_, i) => i !== ri,
                        ),
                      })
                    }
                    className="inline-flex h-9 w-9 shrink-0 items-center justify-center self-end rounded-lg text-red-400 hover:text-red-600 sm:self-auto"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              ))}
            </div>
            <button
              type="button"
              onClick={() =>
                onChange({
                  ...question,
                  skipLogic: [
                    ...(question.skipLogic ?? []),
                    {
                      operator: "equals",
                      value: question.options[0]?.value ?? "",
                      skipToOrder: laterQuestions[0]?.order ?? 0,
                    },
                  ],
                })
              }
              className="mt-2 text-sm font-semibold text-blue-600 hover:text-blue-800"
            >
              + Add Skip Rule
            </button>
          </div>
        )}
      </div>
      )}
    </div>

    <ConfirmationModal
      isOpen={showDeleteModal}
      onClose={() => setShowDeleteModal(false)}
      onConfirm={() => {
        setShowDeleteModal(false);
        onDelete();
      }}
      title="Delete Question"
      message="Are you sure you want to delete this question? This action cannot be undone."
      isConfirming={false}
    />

    <ConfirmationModal
      isOpen={showOptionDeleteModal.isOpen}
      onClose={() => setShowOptionDeleteModal({ isOpen: false, optIndex: null })}
      onConfirm={() => {
        if (showOptionDeleteModal.optIndex !== null) {
          setShowOptionDeleteModal({ isOpen: false, optIndex: null });
          removeOption(showOptionDeleteModal.optIndex);
        }
      }}
      title="Delete Option"
      message="Are you sure you want to delete this option?"
      isConfirming={false}
    />
    </>
  );
}
