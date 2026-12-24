"use client";

export function NumericAnswerInput({
  value,
  onChange,
  label = "Your numeric answer",
}: {
  value: string;
  onChange: (value: string) => void;
  label?: string;
}) {
  return (
    <label className="block max-w-sm space-y-1.5 text-sm font-medium text-slate-800 dark:text-slate-100">
      <span>{label}</span>
      <input
        type="text"
        inputMode="decimal"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder="Enter a number"
        aria-label={label}
        className="sb-input w-full"
      />
    </label>
  );
}
