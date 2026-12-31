import { json, owner } from '@/lib/http.ts';
import { listMine, saveProduct } from '@/lib/products.ts';

export const GET = owner(({ user, query }) => listMine(user, query));
export const POST = owner(async ({ req, user }) => Response.json(await saveProduct(user, null, await json(req)), { status: 201 }));
