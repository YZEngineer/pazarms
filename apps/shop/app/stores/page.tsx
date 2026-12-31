import { serverLang } from '@bulut/shared/server';
import { pageCount, qs, type Page, type StoreCard } from '@bulut/shared/types';
import { StoreGrid } from '@/components/cards';
import { FilterForm, InUse, LookFurther, PageLinks, SortBar } from '@/components/filters';
import { Located, LocationNote } from '@/components/location';
import { filters, get, type Search } from '@/lib/api';

export const generateMetadata = async () => ({ title: (await serverLang()).t('المتاجر') });
export default async function Stores({ searchParams }: { searchParams: Search }) {
  const { lang, t } = await serverLang(), { f, place } = await filters(searchParams);
  const [cities, list] = await Promise.all([get<string[]>('/cities'), get<Page<StoreCard>>('/stores' + qs({ q: f('q'), city: f('city'), page: f('page'), ...place }))]);
  const used: [string, string][] = [];
  if (f('q')) used.push(['q', f('q')]);
  if (f('city')) used.push(['city', f('city')]);
  if ('lat' in place) used.push(['lat lng km', t('موقعك مفعّل')]);
  return <main className="wrap">
    <h1>{t('المتاجر')}</h1>
    <Located><div className="results">
      <FilterForm used={['q', 'city'].filter(f).length}>
        <label>{t('المدينة')}<select name="city" defaultValue={f('city')}><option value="">{t('كل المدن')}</option>{cities.map(c => <option key={c}>{c}</option>)}</select></label>
        <label>{t('اسم المتجر')}<input name="q" type="search" defaultValue={f('q')} /></label>
        <button className="btn dark">{t('تطبيق')}</button>
      </FilterForm>
      <div className="stack" style={{ gap: 26 }}>
        <SortBar of="shops" />
        {!('lat' in place) && <LocationNote />}
        <div className="row between"><p className="muted" aria-live="polite">{t('عدد النتائج:')} <b>{list.total}</b></p><InUse items={used} /></div>
        {list.items.length ? <StoreGrid lang={lang} items={list.items} /> : 'lat' in place && f('km') ? <LookFurther km={f('km')} /> : <p className="empty">{t('لا توجد متاجر بهذه المواصفات. جرّب مدينة أخرى أو مسافة أكبر.')}</p>}
        <PageLinks page={list.pageNumber} count={pageCount(list)} />
      </div>
    </div></Located>
  </main>;
}
