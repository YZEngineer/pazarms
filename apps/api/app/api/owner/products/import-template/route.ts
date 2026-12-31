import { categories } from '@/lib/catalog.ts';
import { owner } from '@/lib/http.ts';
import { isTurkish } from '@/lib/lang.ts';
import { template } from '@/lib/sheet.ts';

export const GET = owner(async ({ user }) => new Response(await template((await categories()).map(c => (isTurkish() && c.nameTr) || c.name), user.app === 'pazar'), {
  headers: { 'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', 'Content-Disposition': 'attachment; filename="products.xlsx"' },
}));
