import { serverLang } from '@bulut/shared/server';
import { categoryName } from '@bulut/shared/text';
import { pageCount, qs, type Page, type ProductCard, type PublicCategory, type StoreCard } from '@bulut/shared/types';
import { filters, get, type Search } from '@/lib/api';
import { ProductGrid } from './cards';
import { FilterForm, InUse, LookFurther, PageLinks, SortBar } from './filters';
import { Kinds } from './kinds';
import { Located, LocationNote } from './location';
import { ProductTable } from './product-table';

/** Product search with its filters. With a store it shows only that store's products. */
export async function ProductResults({ search, store = '' }: { search: Search; store?: string }) {
  const { lang, t } = await serverLang(), { f, place } = await filters(search);
  const [categories, cities, stores, list] = await Promise.all([
    get<PublicCategory[]>('/categories'), store ? [] : get<string[]>('/cities'), store ? null : get<Page<StoreCard>>('/stores?size=60'),
    get<Page<ProductCard>>('/products' + qs({ q: f('q'), category: f('category'), store: store || f('store'), city: f('city'), minPrice: f('min'), maxPrice: f('max'), available: !!f('available'), sort: f('sort'), page: f('page'), ...place })),
  ]);
  const base = store ? `/stores/${encodeURIComponent(store)}` : '/products', near = 'lat' in place, picked = categories.find(c => c.slug === f('category'));
  const kind = (category: string) => base + qs({ q: f('q'), store: store ? '' : f('store'), city: f('city'), min: f('min'), max: f('max'), available: f('available'), sort: f('sort'), lat: f('lat'), lng: f('lng'), km: f('km'), category });
  const used: [string, string][] = [];
  if (f('q')) used.push(['q', f('q')]);
  if (picked) used.push(['category', categoryName(lang, picked)]);
  if (!store && f('store')) used.push(['store', stores?.items.find(s => s.slug === f('store'))?.name ?? f('store')]);
  if (!store && f('city')) used.push(['city', f('city')]);
  if (f('min')) used.push(['min', `${t('السعر من')} ${f('min')}`]);
  if (f('max')) used.push(['max', `${t('السعر إلى')} ${f('max')}`]);
  if (near) used.push([f('sort') === 'near' ? 'lat lng km sort' : 'lat lng km', t('موقعك مفعّل')]);
  return <Located>
    {store ? <h2>{t('منتجات المتجر')}</h2> : <><h1>{t('المنتجات')}</h1><Kinds lang={lang} items={categories} href={kind} picked={f('category')} label={t('التصنيف')} /></>}
    <div className="results">
      <FilterForm used={['city', 'store', 'min', 'max'].filter(k => f(k) && !(store && k !== 'min' && k !== 'max')).length}>
        {store && <label>{t('اسم المنتج')}<input name="q" type="search" defaultValue={f('q')} /></label>}
        {!store && <label>{t('المدينة')}<select name="city" defaultValue={f('city')}><option value="">{t('كل المدن')}</option>{cities.map(c => <option key={c}>{c}</option>)}</select></label>}
        {stores && <label>{t('المتجر')}<select name="store" defaultValue={f('store')}><option value="">{t('كل المتاجر')}</option>{stores.items.map(s => <option key={s.slug} value={s.slug}>{s.name}</option>)}</select></label>}
        <div className="pair"><label>{t('السعر من')}<input name="min" type="number" min="0" step="any" inputMode="decimal" defaultValue={f('min')} /></label>
          <label>{t('السعر إلى')}<input name="max" type="number" min="0" step="any" inputMode="decimal" defaultValue={f('max')} /></label></div>
        <button className="btn dark">{t('تطبيق')}</button>
        {(f('min') || f('max')) && <p className="muted small">{t('المنتجات التي لم يُكتب سعرها لا تظهر مع فلتر السعر.')}</p>}
      </FilterForm>
      <div className="stack" style={{ gap: 22 }}>
        <SortBar of={store ? 'one shop' : 'products'} />
        {!store && !near && <LocationNote />}
        <div className="row between"><p className="muted" aria-live="polite">{t('عدد النتائج:')} <b>{list.total}</b></p><InUse items={used} /></div>
        {list.items.length ? !store && f('q') ? <ProductTable lang={lang} items={list.items} near={near} /> : <ProductGrid lang={lang} items={list.items} showStore={!store} /> : near && f('km') ? <LookFurther km={f('km')} /> : <p className="empty">{t('لا توجد منتجات بهذه المواصفات. جرّب كلمة أقصر أو احذف بعض الفلاتر.')}</p>}
        <PageLinks page={list.pageNumber} count={pageCount(list)} />
      </div>
    </div>
  </Located>;
}
