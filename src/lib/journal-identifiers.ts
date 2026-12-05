export function normalizeIssn(value: string | null | undefined): string | null {
  const clean = (value ?? "").replace(/[^0-9X]/gi, "").toUpperCase();
  if (clean.length !== 8) return null;

  let sum = 0;
  for (let index = 0; index < 7; index += 1) {
    const digit = Number(clean[index]);
    if (!Number.isInteger(digit)) return null;
    sum += digit * (8 - index);
  }

  const remainder = (11 - (sum % 11)) % 11;
  const expected = remainder === 10 ? "X" : String(remainder);
  return clean[7] === expected ? clean : null;
}
