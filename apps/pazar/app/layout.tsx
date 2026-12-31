import type { Viewport } from 'next';
import { LangProvider } from '@bulut/shared/client';
import { serverLang } from '@bulut/shared/server';
import { direction } from '@bulut/shared/text';
import { fonts } from '@bulut/shared/fonts';
import '@bulut/shared/styles.css';

export const viewport: Viewport = { themeColor: '#14233d' };
export async function generateMetadata() {
  return { title: { default: 'Pazar', template: '%s | Pazar' }, robots: { index: false } };
}

export default async function Layout({ children }: { children: React.ReactNode }) {
  const { lang } = await serverLang();
  return <html lang={lang} dir={direction(lang)} className={fonts}><body><LangProvider lang={lang}>{children}</LangProvider></body></html>;
}
