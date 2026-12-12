"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Select } from "@/components/ui/Select";
import { FieldLabel } from "@/components/ui/FieldLabel";
import { CharacterCounter } from "@/components/ui/CharacterCounter";
import { TextField } from "@/components/ui/TextField";
import { CautionNote } from "@/components/ui/CautionNote";
import { Editor } from "@/components/ui/Editor";
import { FormCancelButton } from "@/components/ui/FormCancelButton";
import { SubmitBtnWithAuth } from "@/components/ui/SubmitBtnWithAuth";
import { createExamQuestion } from "@/app/actions/exam-prep";
import { uploadContentImageAction } from "@/app/actions/content-images";
import { useToast } from "@/components/ui/Toast";
import { getRichTextLength } from "@/lib/html";
import {
  MAX_QUESTION_EXPLANATION,
  MAX_QUESTION_STEM,
  MAX_QUESTION_TOPIC,
} from "@/lib/constants";

interface SubjectOption {
  id: string;
  name: string;
  slug: string;
  paperKind: string;
  units: Array<{ id: string; unitNumber: number; title: string }>;
}

export function QuestionComposer({
  subjects,
}: {
  subjects: SubjectOption[];
}) {
  const router = useRouter();
  const { toast } = useToast();

  const [subjectId, setSubjectId] = useState(subjects[0]?.id ?? "");
  const selectedSubject = subjects.find((s) => s.id === subjectId);
  const [unitId, setUnitId] = useState("");
  const [questionType, setQuestionType] = useState("SINGLE_CHOICE");
  const [topic, setTopic] = useState("");
  const [stem, setStem] = useState("");

  const [options, setOptions] = useState([
    { id: "1", label: "1", text: "" },
    { id: "2", label: "2", text: "" },
    { id: "3", label: "3", text: "" },
    { id: "4", label: "4", text: "" },
  ]);
  const [correctOptionIds, setCorrectOptionIds] = useState<string[]>(["1"]);
  const [explanation, setExplanation] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const handleInlineImageUpload = async (
    formData: FormData,
  ): Promise<string | null> => {
    const data = await uploadContentImageAction(formData, "exam-question-inline");
    if ("success" in data) {
      toast(data.message, "error");
      return null;
    }
    return data.url;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const stemLength = getRichTextLength(stem);
    if (stemLength < 10) {
      toast("Question stem must be at least 10 characters.", "error");
      return;
    }
    if (stemLength > MAX_QUESTION_STEM) {
      toast(`Question stem exceeds ${MAX_QUESTION_STEM} characters.`, "error");
      return;
    }

    setSubmitting(true);
    try {
      const res = await createExamQuestion({
        subjectId,
        unitId: unitId || null,
        examType: "UGC_NET",
        paperKind:
          (selectedSubject?.paperKind as "PAPER_1" | "PAPER_2") ?? "PAPER_2",
        questionType,
        topic: topic.trim() || null,
        stem,
        options: options.filter((o) => o.text.trim().length > 0),
        correctOptionIds,
        answerStatus: correctOptionIds.length > 1 ? "MULTIPLE" : "SINGLE",
        explanation: getRichTextLength(explanation) > 0 ? explanation : null,
      });
      if (!res.success || !res.data) {
        toast(res.error || "Failed to publish question.", "error");
        return;
      }
      toast("Question published to the Question Bank!", "success");
      router.push(`/learn/questions/${res.data.slug}`);
      router.refresh();
    } finally {
      setSubmitting(false);
    }
  };

  const stemCharCount = getRichTextLength(stem);
  const explanationCharCount = getRichTextLength(explanation);

  return (
    <form
      onSubmit={handleSubmit}
      className="sb-surface-strong flex flex-col gap-5 p-4 sm:p-6 md:p-10"
    >
      <CautionNote />
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-1.5">
          <FieldLabel
            htmlFor="q-subject"
            tip="Choose Paper 1 (common to all subjects) or Paper 2 (Commerce / Management)."
          >
            Subject
          </FieldLabel>
          <Select
            id="q-subject"
            className="sb-input"
            required
            value={subjectId}
            onChange={(e) => {
              setSubjectId(e.target.value);
              setUnitId("");
            }}
          >
            {subjects.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </Select>
        </div>

        <div className="space-y-1.5">
          <FieldLabel
            htmlFor="q-unit"
            optional
            tip="Tagging the official UGC-NET syllabus unit enables unit-wise practice and Google indexing."
          >
            Syllabus Unit
          </FieldLabel>
          <Select
            id="q-unit"
            className="sb-input"
            value={unitId}
            onChange={(e) => setUnitId(e.target.value)}
          >
            <option value="">Select unit (recommended)</option>
            {(selectedSubject?.units ?? []).map((u) => (
              <option key={u.id} value={u.id}>
                Unit {u.unitNumber}: {u.title}
              </option>
            ))}
          </Select>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-1.5">
          <FieldLabel htmlFor="q-type">Question Format</FieldLabel>
          <Select
            id="q-type"
            className="sb-input"
            value={questionType}
            onChange={(e) => setQuestionType(e.target.value)}
          >
            <option value="SINGLE_CHOICE">Single Choice</option>
            <option value="MULTI_STATEMENT">Multiple Statements (A, B, C, D only)</option>
            <option value="ASSERTION_REASON">Assertion &amp; Reason</option>
            <option value="MATCH_THE_FOLLOWING">Match LIST-I with LIST-II</option>
            <option value="SEQUENCE_ORDER">Chronological / Sequence Order</option>
            <option value="DATA_INTERPRETATION">Data Interpretation</option>
          </Select>
        </div>

        <TextField
          id="q-topic"
          name="topic"
          label="Topic"
          optional
          maxLength={MAX_QUESTION_TOPIC}
          value={topic}
          onValueChange={setTopic}
          placeholder="e.g., Mann-Whitney U Test, Modigliani-Miller Hypothesis"
        />
      </div>

      <div className="space-y-1.5">
        <FieldLabel
          tip="Use the editor toolbar for bold, lists, tables (Match LIST-I / LIST-II), or inline images."
        >
          Question Stem
        </FieldLabel>
        <Editor
          value={stem}
          onChange={setStem}
          maxLength={MAX_QUESTION_STEM}
          showCharCount={false}
          className="max-h-80"
          scrollable
          onImageUpload={handleInlineImageUpload}
        />
        <CharacterCounter value={stemCharCount} max={MAX_QUESTION_STEM} />
      </div>

      <div className="space-y-3">
        <FieldLabel tip="Click the option badge (1–4) to mark the correct official answer.">
          Answer Options
        </FieldLabel>
        {options.map((opt, idx) => {
          const isCorrect = correctOptionIds.includes(opt.id);
          return (
            <div key={opt.id} className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setCorrectOptionIds([opt.id])}
                aria-label={`Mark option ${opt.label} as correct`}
                className={`h-9 w-9 shrink-0 rounded-xl border text-xs font-bold transition-colors ${
                  isCorrect
                    ? "border-emerald-600 bg-emerald-600 text-white"
                    : "border-slate-200 text-slate-600 dark:border-slate-700 dark:text-slate-300"
                }`}
              >
                ({opt.label})
              </button>
              <input
                type="text"
                required={idx < 2}
                maxLength={2000}
                value={opt.text}
                onChange={(e) => {
                  const val = e.target.value;
                  setOptions((prev) =>
                    prev.map((item) =>
                      item.id === opt.id ? { ...item, text: val } : item,
                    ),
                  );
                }}
                placeholder={`Option (${opt.label}) text`}
                className="sb-input min-w-0 flex-1"
              />
            </div>
          );
        })}
      </div>

      <div className="space-y-1.5">
        <FieldLabel
          optional
          tip="Explain why the right option is correct and briefly why the other options are incorrect."
        >
          Original Explanation
        </FieldLabel>
        <Editor
          value={explanation}
          onChange={setExplanation}
          maxLength={MAX_QUESTION_EXPLANATION}
          showCharCount={false}
          className="max-h-80"
          scrollable
          onImageUpload={handleInlineImageUpload}
        />
        <CharacterCounter
          value={explanationCharCount}
          max={MAX_QUESTION_EXPLANATION}
        />
      </div>

      <div className="flex justify-end gap-3 pt-2">
        <FormCancelButton href="/learn?tab=questions" />
        <SubmitBtnWithAuth
          loadingText="Publishing..."
          disabled={submitting}
        >
          Publish Question
        </SubmitBtnWithAuth>
      </div>
    </form>
  );
}
