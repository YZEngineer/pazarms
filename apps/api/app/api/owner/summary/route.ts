import { owner } from '@/lib/http.ts';
import { summary } from '@/lib/products.ts';

export const GET = owner(async ({ user }) => (await summary(user)) ?? null);
