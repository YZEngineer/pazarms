import Link from 'next/link';
import { priceText, translator, type Lang } from '@bulut/shared/text';
import type { ProductCard } from '@bulut/shared/types';
import { Icon, Photo, Sign, WhatsApp } from '@bulut/shared/ui';
import { reach } from '@/lib/reach';
import { TurnOn } from './location';
import { colour } from './front';

/** Search results, to compare shops and contact one without opening each product. On a narrow screen every row becomes a card with labels. */
export function ProductTable({ lang, items, near }: { lang: Lang; items: ProductCard[]; near: boolean }) {
  const t = translator(lang), none = <span className="muted">{t('لا يوجد بيانات')}</span>;
  return <div className="panel answers"><table>
    <thead><tr><th>{t('المنتج')}</th><th>{t('المتجر')}</th><th>{t('المسافة')}</th><th>{t('العنوان')}</th><th>{t('السعر')}</th><th>{t('التواصل')}</th><th>{t('الموقع')}</th></tr></thead>
    <tbody>{items.map(p => { const to = reach(p, t('مرحباً، شفت "{0}" على Bulut. هل هو متوفر؟', p.name)); return <tr key={p.id}>
      <td><Link className="what" href={`/products/${p.id}`}><Photo small src={p.imageUrl} name={p.name} /><b>{p.name}</b></Link><Sign lang={lang} available={p.isAvailable} />{p.isPromoted && <span className="promo"><Icon name="star" size={14} />{t('مُروَّج')}</span>}</td>
      <td data-label={t('المتجر')}><Link className="from" style={colour(p.storeSlug)} href={`/stores/${encodeURIComponent(p.storeSlug)}`}>{p.storeName}</Link></td>
      <td data-label={t('المسافة')}>{p.distanceKm === null ? near ? <span className="muted">{t('المتجر لم يحدد موقعه')}</span> : <TurnOn /> : <>{p.distanceKm} {t('كم')}</>}</td>
      <td data-label={t('العنوان')}>{p.city}{p.address && `${t('،')} ${p.address}`}</td>
      <td data-label={t('السعر')}>{p.price === null ? <span className="muted">{t('مجهول')}</span> : <b>{priceText(lang, p.price)}</b>}</td>
      <td data-label={t('التواصل')}>{to.call ? <div className="ways"><a className="ltr" href={to.call}>{p.phone}</a>
        <a className="round" href={to.sms!} aria-label={`${t('رسالة SMS')}: ${p.storeName}`} title={t('رسالة SMS')}><Icon name="sms" /></a>
        {to.whatsapp && <a className="round" target="_blank" rel="noopener" href={to.whatsapp} aria-label={`${t('واتساب')}: ${p.storeName}`} title={t('واتساب')}><WhatsApp /></a>}</div> : none}</td>
      <td data-label={t('الموقع')}>{to.map ? <a className="round" target="_blank" rel="noopener" href={to.map} aria-label={`${t('الطريق للمتجر')}: ${p.storeName}`} title={t('الطريق للمتجر')}><Icon name="pin" /></a> : none}</td>
    </tr>; })}</tbody></table></div>;
}
