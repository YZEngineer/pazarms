import { cookies } from 'next/headers';
import { LANG_COOKIE, langOf, translator } from './text';

/** Language of the visitor, for pages rendered on the server. */
export async function serverLang() {
  const lang = langOf((await cookies()).get(LANG_COOKIE)?.value);
  return { lang, t: translator(lang) };
}
