import { AsyncLocalStorage } from 'node:async_hooks';

export type Lang = 'ar' | 'tr';
const current = new AsyncLocalStorage<Lang>();
export const withLang = <T>(lang: Lang, work: () => T) => current.run(lang, work);
export const isTurkish = () => current.getStore() === 'tr';
/** A message in the language of the request: Arabic unless it asked for Turkish. */
export const T = (ar: string, tr: string) => (isTurkish() ? tr : ar);
