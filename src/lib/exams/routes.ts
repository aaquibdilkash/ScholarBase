/**
 * The canonical URLs for the Exams module.
 *
 * The legacy `/results` and `/exams-and-results` routes are kept alive by
 * permanent redirects in `next.config.ts`; internal links must use these
 * helpers so route changes never need a sweep across call sites.
 */
export const EXAMS_BASE_PATH = "/exams";

export const EXAMS_ADD_PATH = `${EXAMS_BASE_PATH}/add`;

export function examHref(id: string): string {
  return `${EXAMS_BASE_PATH}/${id}`;
}

export function examEditHref(id: string): string {
  return `${examHref(id)}/edit`;
}
