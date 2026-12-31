import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { hashPassword } from './auth.ts';
import { many, one, pool, run, tx } from './db.ts';
import { saveImage } from './images.ts';
import { publish, touch } from './sync.ts';
import { slugify } from './text.ts';

// Invented shops and products; pictures from scripts/draw-demo.mjs. The phone numbers can't belong to anyone.
const CATEGORIES = { grocery: ['بقالة', 'Bakkal'], greens: ['خضار وفواكه', 'Meyve ve sebze'], dairy: ['ألبان وأجبان', 'Süt ürünleri'], bakery: ['مخبوزات وحلويات', 'Unlu mamuller ve tatlı'], spices: ['بهارات ومكسرات', 'Baharat ve kuruyemiş'],
  flowers: ['ورد ونباتات', 'Çiçek ve bitki'], paper: ['قرطاسية', 'Kırtasiye'], cleaning: ['منظفات', 'Temizlik'], tech: ['إلكترونيات', 'Elektronik'] };
type Item = [picture: string, name: string, price: number | null, about: string, available?: false];
interface Shop { name: string; about: string; city: string; address: string; at: [number, number]; kind: keyof typeof CATEGORIES; items: Item[]; waits?: true }
const SHOPS: Shop[] = [
  { name: 'بقالة الحي', kind: 'grocery', city: 'بورصة', address: 'شارع السوق 12، نيلوفر', at: [40.213, 28.985], about: 'كل يلي بيحتاجه البيت، من الرز والزيت للشاي والعسل. مفتوحين من 8 الصبح لـ 11 بالليل.', items: [
    ['rice', 'أرز بسمتي 1 كغ', 95, 'حبة طويلة، مناسب للكبسة والمندي.'], ['oliveoil', 'زيت زيتون بكر 1 لتر', 420, 'عصرة أولى على البارد، موسم هالسنة.'], ['sugar', 'سكر أبيض 1 كغ', 45, 'سكر ناعم للشاي والحلويات.', false], ['tea', 'شاي أسود 500 غ', 165, 'شاي خرز بنكهة قوية ولون غامق.'],
    ['lentils', 'عدس أحمر 1 كغ', 70, 'بيستوي بسرعة، للشوربة.'], ['olives', 'زيتون أخضر محشي', 120, 'محشي فليفلة حمراء، مرطبان 700 غ.'], ['honey', 'عسل زهور جبلي', 380, 'عسل طبيعي من نحّال محلي، 450 غ.']] },
  { name: 'خضار الريف', kind: 'greens', city: 'بورصة', address: 'ساحة الخضار 3، عثمان غازي', at: [40.19, 29.06], about: 'خضرة وفواكه بتوصل كل يوم الصبح من مزارع بورصة.', items: [
    ['tomato', 'بندورة بلدية', 35, 'السعر للكيلو. حمراء وناضجة، للسلطة.'], ['cucumber', 'خيار طازج', 30, 'السعر للكيلو. خيار صغير ومقرمش.'], ['apple', 'تفاح أحمر', 50, 'السعر للكيلو. من بساتين أماسيا.'], ['lemon', 'ليمون', 40, 'السعر للكيلو. كتير عصير.'],
    ['eggplant', 'باذنجان', 38, 'السعر للكيلو. للمتبل والمقلي.'], ['orange', 'برتقال للعصير', 45, 'السعر للكيلو.'], ['strawberry', 'فريز', null, 'السعر بيتغير كل يوم، اسألنا.'], ['parsley', 'بقدونس', 10, 'الباقة. للتبولة.']] },
  { name: 'ألبان الشام', kind: 'dairy', city: 'إسطنبول', address: 'شارع أكدنيز 45، الفاتح', at: [41.016, 28.945], about: 'لبنة وجبنة ولبن شغل بيت، على الطريقة الشامية.', items: [
    ['labneh', 'لبنة بلدية', 130, 'لبنة كثيفة مع زيت زيتون، نص كيلو.'], ['cheese', 'جبنة بيضاء', 210, 'السعر للكيلو. قليلة الملح.'], ['yogurt', 'لبن زبادي 1 كغ', 65, 'لبن كامل الدسم.'], ['eggs', 'بيض بلدي', 110, 'طبق 15 بيضة.'], ['butter', 'زبدة حيوانية', 175, 'قالب 500 غ.', false], ['milk', 'حليب طازج 1 لتر', 42, 'مبستر، من مبارح المسا.']] },
  { name: 'فرن الساحة', kind: 'bakery', city: 'إسطنبول', address: 'ساحة الجامع 1، إسنيورت', at: [41.034, 28.677], about: 'خبز سخن كل ساعة، ومناقيش من 7 الصبح.', items: [
    ['flatbread', 'خبز عربي', 25, 'ربطة 6 أرغفة، من الفرن مباشرة.'], ['manakish', 'منقوشة زعتر', 40, 'زعتر حلبي وزيت زيتون.'], ['simit', 'كعك بسمسم', 15, 'كعكة كبيرة ومقرمشة.'], ['croissant', 'كرواسون بالزبدة', 35, 'سادة أو شوكولا.'], ['baklava', 'بقلاوة بالفستق', 650, 'السعر للكيلو. فستق حلبي أصلي.'], ['cookies', 'معمول بالتمر', 280, 'السعر للكيلو.']] },
  { name: 'عطارة السوق', kind: 'spices', city: 'غازي عنتاب', address: 'سوق النحاسين 27', at: [37.063, 37.383], about: 'بهارات منطحنها قدامك، ومكسرات محمصة طازة.', items: [
    ['cinnamon', 'عيدان قرفة', 60, '100 غ، قرفة سيلان.'], ['turmeric', 'كركم مطحون', 35, '100 غ.'], ['sumac', 'سماق حلبي', 45, '100 غ، حامض وبدون ملح.'], ['saffron', 'زعفران', null, 'بالغرام. تعال شوفه وشمّه قبل ما تشتري.'], ['coffee', 'قهوة حب محمصة', 320, 'السعر للكيلو. مع هيل أو سادة.'], ['almonds', 'لوز محمص', 390, 'السعر للكيلو. مملح أو بدون ملح.']] },
  { name: 'تقنية بلس', kind: 'tech', city: 'إسطنبول', address: 'مجمع الإلكترونيات، طابق 2، شيشلي', at: [41.06, 28.987], about: 'إكسسوارات موبايل وكمبيوتر، مع كفالة سنة على كل قطعة.', items: [
    ['headphones', 'سماعة لاسلكية', 650, 'بلوتوث، شحنتها بتكفي 30 ساعة.'], ['charger', 'شاحن سريع 25 واط', 290, 'مع كبل Type-C.'], ['powerbank', 'بطارية متنقلة', 540, '10,000 ميلي أمبير.'], ['speaker', 'مكبر صوت محمول', 890, 'مقاوم للماء.', false], ['keyboard', 'لوحة مفاتيح عربي', 480, 'عربي وإنكليزي وتركي، لاسلكية.'], ['phonecase', 'كفر موبايل', 120, 'لأغلب الموديلات. اسألنا عن موديلك.']] },
  { name: 'مكتبة القلم', kind: 'paper', city: 'بورصة', address: 'شارع الجامعة 8، نيلوفر', at: [40.224, 28.873], about: 'كل لوازم المدرسة والجامعة، وتصوير وطباعة.', items: [
    ['notebook', 'دفتر جامعي', 55, '100 ورقة مسطرة.'], ['pencils', 'أقلام تلوين', 85, 'علبة 12 لون.'], ['backpack', 'حقيبة مدرسية', 720, 'ظهر مريح وجيبة للابتوب.'], ['scissors', 'مقص أطفال', 30, 'رأس مدوّر وآمن.']] },
  { name: 'بيت النظافة', kind: 'cleaning', city: 'غازي عنتاب', address: 'حي غازي مختار، شارع 14', at: [37.071, 37.36], about: 'منظفات بالمفرق والجملة، وصابون غار حلبي أصلي.', items: [
    ['detergent', 'سائل غسيل 3 لتر', 210, 'للملابس البيضاء والملونة.'], ['dishsoap', 'سائل جلي بالليمون', 60, '750 مل.'], ['laurel', 'صابون غار حلبي', 75, 'القطعة 200 غ، زيت غار 20%.'], ['sponge', 'إسفنج جلي', 20, 'عبوة 3 قطع.'], ['broom', 'مكنسة قش', 90, 'شغل يدوي.']] },
  { name: 'ورد ليلى', kind: 'flowers', city: 'بورصة', address: 'شارع أتاتورك 60، مودانيا', at: [40.375, 28.883], about: 'باقات للمناسبات ونباتات للبيت.', waits: true, items: [
    ['roses', 'باقة ورد جوري', 450, '11 وردة مع التغليف.'], ['tulips', 'توليب ملوّن', 320, 'بموسمه فقط.'], ['cactus', 'صبّار صغير', 110, 'مع الحوض.'], ['plant', 'نبتة داخلية', 260, 'ما بدها شمس مباشرة.']] },
];

// Ordinary markets, as a new owner would enter them: few pictures, no descriptions. They sell the same everyday products
// at different prices, so searching and comparing has something to show. A missing number is an unwritten price.
const STAPLES: Record<string, [name: string, kind: keyof typeof CATEGORIES]> = {
  flatbread: ['خبز عربي', 'bakery'], simit: ['كعك بسمسم', 'bakery'], milk: ['حليب طازج 1 لتر', 'dairy'], yogurt: ['لبن زبادي 1 كغ', 'dairy'], eggs: ['بيض بلدي', 'dairy'], cheese: ['جبنة بيضاء', 'dairy'], labneh: ['لبنة بلدية', 'dairy'],
  rice: ['أرز بسمتي 1 كغ', 'grocery'], sugar: ['سكر أبيض 1 كغ', 'grocery'], tea: ['شاي أسود 500 غ', 'grocery'], lentils: ['عدس أحمر 1 كغ', 'grocery'], oliveoil: ['زيت زيتون بكر 1 لتر', 'grocery'],
  tomato: ['بندورة بلدية', 'greens'], cucumber: ['خيار طازج', 'greens'], lemon: ['ليمون', 'greens'], apple: ['تفاح أحمر', 'greens'], dishsoap: ['سائل جلي بالليمون', 'cleaning'], detergent: ['سائل غسيل 3 لتر', 'cleaning'] };
const market = (name: string, city: string, address: string, at: [number, number], pictures: string[], prices: Record<string, number | null>, out: string[] = []): Shop =>
  ({ name, city, address, at, about: '', kind: 'grocery', items: Object.entries(prices).map(([k, price]) => [pictures.includes(k) ? k : '', STAPLES[k][0], price, '', ...(out.includes(k) ? [false as const] : [])] as Item) });
const MARKETS: Shop[] = [
  market('ماركت الوفاء', 'بورصة', 'شارع الزهور 5، نيلوفر', [40.217, 28.99], ['rice', 'milk', 'tomato'], { flatbread: 28, milk: 45, yogurt: 68, eggs: 115, cheese: 225, rice: 90, sugar: 42, tea: 170, lentils: 74, oliveoil: 435, tomato: 38, cucumber: 34, lemon: 42, dishsoap: 64, detergent: 225 }, ['yogurt']),
  market('سوبرماركت البركة', 'بورصة', 'شارع الجمهورية 31، عثمان غازي', [40.186, 29.064], ['flatbread', 'eggs'], { flatbread: 24, simit: 14, milk: 40, yogurt: 62, eggs: 105, labneh: 138, rice: 99, sugar: 47, tea: 158, oliveoil: 410, tomato: 33, apple: 52, dishsoap: 57, detergent: 199 }),
  market('ميني ماركت النور', 'إسطنبول', 'شارع فوزي باشا 88، الفاتح', [41.019, 28.94], [], { flatbread: 30, milk: 47, yogurt: null, eggs: 120, cheese: 215, labneh: 125, rice: 105, sugar: 48, tea: 175, tomato: 41, cucumber: 36, dishsoap: 66 }, ['cheese']),
  market('ماركت الياسمين', 'إسطنبول', 'شارع دوغان 9، إسنيورت', [41.037, 28.682], ['oliveoil'], { flatbread: 22, simit: 16, milk: 41, eggs: 108, cheese: 205, rice: 92, sugar: 44, lentils: 66, oliveoil: 425, lemon: 39, apple: 48, detergent: 215 }, ['flatbread']),
  market('ماركت السلام', 'غازي عنتاب', 'شارع الإستقلال 17', [37.067, 37.378], [], { flatbread: 20, milk: 38, yogurt: 58, eggs: 98, cheese: 190, labneh: null, rice: 88, sugar: 41, tea: 160, lentils: 62, tomato: 29, cucumber: 27, lemon: 35, dishsoap: 55 }),
];
/** Everyday food and cleaning is what a market sells, so it is found under groceries too. Categories describe the product, not the shop. */
const EVERYDAY = ['flatbread', 'simit', 'labneh', 'cheese', 'yogurt', 'eggs', 'butter', 'milk', 'tomato', 'cucumber', 'apple', 'lemon', 'eggplant', 'orange', 'parsley', 'dishsoap', 'detergent', 'sponge'];
const keyOf = new Map([...Object.entries(STAPLES).map(([k, [name]]) => [name, k] as const), ...SHOPS.flatMap(s => s.items.map(([k, name]) => [name, k] as const))]);
const kindsOf = (name: string, kind: keyof typeof CATEGORIES): (keyof typeof CATEGORIES)[] => {
  const key = keyOf.get(name) ?? '';
  return [...new Set([STAPLES[key]?.[1] ?? kind, ...(EVERYDAY.includes(key) ? ['grocery' as const] : [])])];
};

/** Sample shops for trying the platform, only when DEMO_PASSWORD is set and they aren't there yet. */
export async function demo() {
  const password = process.env.DEMO_PASSWORD;
  if (!password) return;
  const there = async (n: number) => !!await one(pool('simple'), 'SELECT 1 FROM users WHERE email = $1', [`demo${n}@example.com`]);
  const shops = !await there(1), markets = !await there(SHOPS.length + 1);
  if (!shops && !markets) return;
  const cats = new Map<string, number>();
  for (const [i, [key, [ar, tr]]] of Object.entries(CATEGORIES).entries())
    cats.set(key, (await one<{ id: number }>(pool('catalog'), 'INSERT INTO categories (name, name_tr, slug, sort_order, picture) VALUES ($1, $2, $3, $4, $5) ON CONFLICT (name) DO UPDATE SET name_tr = excluded.name_tr, sort_order = excluded.sort_order RETURNING id', [ar, tr, slugify(ar), i, key]))!.id);
  if (shops) await add(SHOPS, 1, password, cats, Date.now());
  else await regroup(cats);
  if (markets) await add(MARKETS, SHOPS.length + 1, password, cats, Date.now() - 86_400_000); // older, so the newest list keeps its pictures
}

/** The first samples had one category per shop; this gives their everyday products the second one. Touches the sample accounts only. */
async function regroup(cats: Map<string, number>) {
  const names = EVERYDAY.flatMap(k => SHOPS.flatMap(s => s.items.filter(i => i[0] === k).map(i => i[1])));
  const emails = SHOPS.map((_, i) => `demo${i + 1}@example.com`), changed = new Map<string, string[]>();
  await tx('simple', async c => {
    const rows = await many<{ id: string; store: string }>(c, `INSERT INTO product_categories (product_id, category_id) SELECT p.id, $1 FROM products p JOIN stores s ON s.id = p.store_id JOIN users u ON u.id = s.owner_id
      WHERE u.email = ANY($2) AND p.name = ANY($3) ON CONFLICT DO NOTHING RETURNING product_id AS id, (SELECT store_id FROM products WHERE id = product_id) AS store`, [cats.get('grocery'), emails, names]);
    for (const r of rows) changed.set(r.store, [...(changed.get(r.store) ?? []), r.id]);
    for (const [store, ids] of changed) await touch(c, store, ids);
  });
  for (const store of changed.keys()) await publish('simple', store);
}

async function add(shops: Shop[], first: number, password: string, cats: Map<string, number>, now: number) {
  const hash = await hashPassword(password), active: string[] = [];
  for (const [i, s] of shops.entries()) {
    const store = randomUUID(), user = randomUUID(), files = new Map<string, string>();
    for (const [picture] of s.items) if (picture) files.set(picture, await saveImage(await readFile(path.join(/* turbopackIgnore: true */ process.cwd(), 'demo', picture + '.webp'))));
    await tx('simple', async c => {
      await run(c, 'INSERT INTO users (id, email, full_name, password_hash) VALUES ($1, $2, $3, $4)', [user, `demo${first + i}@example.com`, `صاحب ${s.name}`, hash]);
      await run(c, 'INSERT INTO stores (id, owner_id, name, description, phone, city, address, latitude, longitude) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)', [store, user, s.name, s.about || null, `0500 000 00 ${String(first + i).padStart(2, '0')}`, s.city, s.address, ...s.at]);
      const ids: (string | null)[] = [null];
      for (const [k, [picture, name, price, about, available = true]] of s.items.entries()) {
        const id = randomUUID();
        ids.push(id);
        // The first product of every shop, then the second of every shop: the newest list shows a bit of everything.
        await run(c, 'INSERT INTO products (id, store_id, name, description, price, is_available, created_at) VALUES ($1, $2, $3, $4, $5, $6, $7)', [id, store, name, about || null, price, available, new Date(now - (k * shops.length + i) * 1000)]);
        for (const kind of kindsOf(name, s.kind)) await run(c, 'INSERT INTO product_categories (product_id, category_id) VALUES ($1, $2)', [id, cats.get(kind)]);
        if (picture) await run(c, 'INSERT INTO product_images (id, product_id, path, sort_order) VALUES ($1, $2, $3, 0)', [randomUUID(), id, files.get(picture)]);
      }
      await touch(c, store, ids);
    });
    await publish('simple', store);
    if (!s.waits) active.push(store);
  }
  await run(pool('catalog'), `UPDATE stores SET status = 'Active' WHERE source = 'simple' AND source_store_id = ANY($1)`, [active]);
}
