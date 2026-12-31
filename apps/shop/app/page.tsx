import Link from 'next/link';
import { serverLang } from '@bulut/shared/server';
import { qs, type Page, type ProductCard, type PublicCategory, type StoreCard } from '@bulut/shared/types';
import { ProductGrid } from '@/components/cards';
import { NearMe } from '@/components/filters';
import { Front } from '@/components/front';
import { Kinds } from '@/components/kinds';
import { SearchBox } from '@/components/search-box';
import { get } from '@/lib/api';

const Cloud = ({ w, ...style }: { w: number } & React.CSSProperties) => <svg className="cloud" style={style} width={w} viewBox="0 -3 50 29" aria-hidden="true"><path fill="currentColor" d="M12 25a9 9 0 0 1-1.500-17.800A12.500 12.500 0 0 1 33.500 6 9.700 9.700 0 0 1 40 25z" /></svg>;

export default async function Home() {
  const { lang, t } = await serverLang();
  const [categories, stores, products, promoted] = await Promise.all([get<PublicCategory[]>('/categories'), get<Page<StoreCard>>('/stores?size=10'), get<Page<ProductCard>>('/products' + qs({ size: 10, available: true })), get<Page<ProductCard>>('/products' + qs({ size: 10, promoted: true }))]);
  return <>
    <section className="sky">
      <Cloud w={190} top={40} insetInlineStart="5%" /><Cloud w={120} top={190} insetInlineStart="17%" opacity={.8} /><Cloud w={230} top={90} insetInlineEnd="4%" animationDuration="80s" />
      <div className="wrap say">
        <h1>{t('شو في بمتاجر الحي اليوم؟')}</h1>
        <p>{t('ابحث عن منتج، وشوف مين عنده إياه وإذا متوفر، قبل ما تطلع من البيت.')}</p>
        <SearchBox big />
        <NearMe target="/stores" />
      </div>
      <nav className="street" aria-label={t('أحدث المتاجر')}>{stores.items.map((s, i) => <Front key={s.slug} s={s} lang={lang} street={i} />)}</nav>
      <div className="pavement" aria-hidden="true" />
    </section>
    <main className="wrap" style={{ gap: 56, paddingTop: 48 }}>
      {!stores.items.length && <p className="empty">{t('لا توجد متاجر بعد.')}</p>}
      {promoted.items.length > 0 && <section className="stack" style={{ gap: 24 }}><h2>{t('مختارات المتاجر اليوم')}</h2><ProductGrid lang={lang} items={promoted.items} /></section>}
      {categories.some(c => c.productCount) && <section className="stack"><h2>{t('عن شو عم تدوّر؟')}</h2><Kinds lang={lang} items={categories} href={slug => '/products' + qs({ category: slug })} label={t('التصنيفات')} /></section>}
      {products.items.length > 0 && <section className="stack" style={{ gap: 24 }}><div className="row between"><h2>{t('وصل جديد')}</h2><Link className="more" href="/products">{t('كل المنتجات')}</Link></div><ProductGrid lang={lang} items={products.items} /></section>}
    </main>
    <section className="invite"><div className="wrap">
      <div className="stack"><h2 style={{ fontSize: 'clamp(2rem, 5vw, 3rem)' }}>{t('عندك متجر؟ خلّي الحي يشوف رفوفك')}</h2><p>{t('اكتب اسم المنتج فقط لتبدأ. السعر والصورة والوصف اختياري، وما في داعي تكتب كميات.')}</p><div><a className="btn main" href="/owner">{t('افتح متجرك')}</a></div></div>
      <ol><li>{t('سجّل متجرك واكتب مدينته ورقم هاتفه.')}</li><li>{t('أضف منتجاتك واحداً واحداً، أو ارفع ملف Excel عندك.')}</li><li>{t('بعد موافقة الإدارة يظهر متجرك للناس القريبين منك.')}</li></ol>
    </div></section>
  </>;
}
