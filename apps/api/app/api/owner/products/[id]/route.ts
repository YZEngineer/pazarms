import { json, noContent, owner, uuid } from '@/lib/http.ts';
import { getMine, removeProduct, saveProduct } from '@/lib/products.ts';

type P = { id: string };
export const GET = owner<P>(async ({ user, params }) => getMine(user, uuid(params.id)));
export const PUT = owner<P>(async ({ req, user, params }) => saveProduct(user, uuid(params.id), await json(req)));
export const DELETE = owner<P>(async ({ user, params }) => { await removeProduct(user, uuid(params.id)); return noContent(); });
