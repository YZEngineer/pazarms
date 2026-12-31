// Letters people type interchangeably: Turkish dotted and dotless i, Arabic alef, taa marbuta and yaa forms.
export const FOLD_FROM = 'İIıأإآةى', FOLD_TO = 'iiiاااهي';
export const fold = (s: string) => [...s].map(c => { const i = FOLD_FROM.indexOf(c); return i < 0 ? c : FOLD_TO[i]; }).join('');

/** Trimmed text, or null when nothing is left. PostgreSQL can't store the NUL character. */
export const clean = (s: string | null | undefined) => s?.replaceAll('\0', '').trim() || null;

/** Lower-case letters and digits of any script, joined by hyphens. */
export function slugify(s: string): string {
  const slug = s.trim().toLowerCase().normalize('NFC').replace(/\p{Mn}/gu, '').replace(/[^\p{L}\p{Nd}]+/gu, '-').replace(/^-+|-+$/g, '');
  return [...slug].slice(0, 80).join('').replace(/-+$/, '') || 'store';
}

/** SQL: the column contains the text, whatever the spelling variant. The parameter comes from `pattern`. */
export const contains = (column: string, param: number) => `translate(${column}, '${FOLD_FROM}', '${FOLD_TO}') ILIKE $${param} ESCAPE '\\'`;
export const pattern = (s: string) => '%' + fold(s.trim()).replace(/[\\%_]/g, '\\$&') + '%';
