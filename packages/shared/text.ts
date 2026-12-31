import { TR } from './tr';

export type Lang = 'ar' | 'tr';
export const LANG_COOKIE = 'bulut.lang';
/** Arabic unless the visitor chose Turkish. */
export const langOf = (cookie: string | undefined): Lang => (cookie === 'tr' ? 'tr' : 'ar');
export const direction = (lang: Lang) => (lang === 'ar' ? 'rtl' : 'ltr');

export type T = (ar: string, ...args: (string | number)[]) => string;
/** Arabic text is the key; Turkish comes from tr.ts. {0} is replaced by the first argument. */
export const translator = (lang: Lang): T => (ar, ...args) =>
  (lang === 'tr' ? TR[ar] ?? ar : ar).replace(/\{(\d)\}/g, (_, i) => String(args[+i]));

export const categoryName = (lang: Lang, c: { name: string; nameTr: string | null }) => (lang === 'tr' && c.nameTr) || c.name;

/** Western digits, as in the rest of the site. */
export function priceText(lang: Lang, v: number | null): string {
  if (v === null) return translator(lang)('اسأل عن السعر');
  return new Intl.NumberFormat(lang === 'tr' ? 'tr-TR' : 'ar-u-nu-latn', { style: 'currency', currency: 'TRY', currencyDisplay: 'narrowSymbol', minimumFractionDigits: 0, maximumFractionDigits: 2 }).format(v);
}
