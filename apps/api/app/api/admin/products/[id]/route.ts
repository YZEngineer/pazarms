import { admin, json, noContent, uuid } from '@/lib/http.ts';
import { getMine, ownerOf, removeProduct, saveProduct } from '@/lib/products.ts';

type P = { id: string };
export const GET = admin<P>(async ({ params }) => getMine(await ownerOf('product', uuid(params.id)), uuid(params.id)));
export const PUT = admin<P>(async ({ req, params }) => saveProduct(await ownerOf('product', uuid(params.id)), uuid(params.id), await json(req)));
export const DELETE = admin<P>(async ({ params }) => { await removeProduct(await ownerOf('product', uuid(params.id)), uuid(params.id)); return noContent(); });
