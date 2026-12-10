/**
 * Character count for a bounded field.
 *
 * Turns red once the value is over the limit, so a form that lets a user type
 * past `maxLength` (or counts a derived value) still warns before submit.
 */
export function CharacterCounter({
  value,
  max,
}: {
  value: number;
  max: number;
}) {
  const over = value > max;
  return (
    <div
      aria-live="polite"
      className={
        over
          ? "mt-1 text-xs text-red-600 dark:text-red-400"
          : "sb-counter mt-1"
      }
    >
      {value}/{max} characters
    </div>
  );
}
