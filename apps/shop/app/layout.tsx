import type { Viewport } from 'next';
import Link from 'next/link';
import { LangProvider, LangSwitch } from '@bulut/shared/client';
import { fonts } from '@bulut/shared/fonts';
import { serverLang } from '@bulut/shared/server';
import { direction } from '@bulut/shared/text';
import { Icon, Logo } from '@bulut/shared/ui';
import { NavLink } from '@/components/nav-link';
import { HeaderSearch } from '@/components/search-box';
import '@bulut/shared/styles.css';

export const viewport: Viewport = { themeColor: '#c9e6f7' };
export async function generateMetadata() {
  const { t } = await serverLang();
  return { title: { default: t('Bulut: متاجر ومنتجات قريبة منك'), template: '%s | Bulut' }, description: t('ابحث عن منتج، وشوف مين عنده إياه وإذا متوفر، قبل ما تطلع من البيت.') };
}

export default async function Layout({ children }: { children: React.ReactNode }) {
  const { lang, t } = await serverLang();
  return (
    <html lang={lang} dir={direction(lang)} className={fonts}><body><LangProvider lang={lang}>
      <header className="top"><div className="wrap">
        <Link className="brand" href="/"><Logo />Bulut</Link>
        <nav aria-label={t('القائمة')}><NavLink href="/stores">{t('المتاجر')}</NavLink><NavLink href="/products">{t('المنتجات')}</NavLink></nav>
        <HeaderSearch />
        <div className="end"><LangSwitch /><a className="btn dark tiny to-owner" href="/owner">{t('افتح متجرك')}</a></div>
      </div></header>
      {children}
      <footer className="foot"><div className="wrap"><Link className="brand" href="/"><Logo size={32} />Bulut</Link>
        <nav aria-label={t('روابط')}><Link href="/stores">{t('كل المتاجر')}</Link><Link href="/products">{t('كل المنتجات')}</Link><a href="/owner">{t('دخول أصحاب المتاجر')}</a></nav></div></footer>
      <nav className="tabs" aria-label={t('القائمة')}><NavLink href="/"><Icon name="search" />{t('الرئيسية')}</NavLink><NavLink href="/stores"><Icon name="shop" />{t('المتاجر')}</NavLink><NavLink href="/products"><Icon name="box" />{t('المنتجات')}</NavLink><a href="/owner"><Icon name="plus" />{t('متجري')}</a></nav>
    </LangProvider></body></html>);
}
