import Link from 'next/link';
import { translator, type Lang } from '@bulut/shared/text';
import type { StoreProfile } from '@bulut/shared/types';
import { Icon, WhatsApp } from '@bulut/shared/ui';
import { reach } from '@/lib/reach';
import { Awning, colour } from './front';

/** Ways to reach a shop. */
export function Contact({ s, lang, about, plain }: { s: StoreProfile; lang: Lang; about?: string; plain?: boolean }) {
  const t = translator(lang), to = reach(s, about ? t('مرحباً، شفت "{0}" على Bulut. هل هو متوفر؟', about) : t('مرحباً، شفت متجركم على Bulut.'));
  return <div className="row">
    {to.call && <a className={plain ? 'btn' : 'btn main'} href={to.call}><Icon name="phone" />{t('اتصال')} <span className="ltr">{s.phone}</span></a>}
    {to.whatsapp && <a className="btn" target="_blank" rel="noopener" href={to.whatsapp}><WhatsApp />{t('واتساب')}</a>}
    {to.map && <a className="btn" target="_blank" rel="noopener" href={to.map}><Icon name="pin" />{t('الطريق للمتجر')}</a>}
  </div>;
}
export const Place = ({ s, lang }: { s: StoreProfile; lang: Lang }) => <p className="place"><Icon name="pin" /><span>{s.city}{s.address && `${translator(lang)('،')} ${s.address}`}</span></p>;

export function Seller({ s, lang, about }: { s: StoreProfile; lang: Lang; about: string }) {
  const t = translator(lang), href = `/stores/${encodeURIComponent(s.slug)}`;
  return <section className="seller" style={colour(s.slug)} aria-label={t('المتجر')}>
    <Link className="name" href={href}>{s.name}</Link><Awning n={17} />
    <div className="in"><Place s={s} lang={lang} /><Contact s={s} lang={lang} about={about} /><div><Link className="more" href={href}>{t('كل منتجات المتجر')}</Link></div></div>
  </section>;
}
