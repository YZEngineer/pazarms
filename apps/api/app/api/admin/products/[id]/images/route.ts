import { admin, upload, uuid } from '@/lib/http.ts';
import { addImage, ownerOf } from '@/lib/products.ts';

export const POST = admin<{ id: string }>(async ({ req, params }) => addImage(await ownerOf('product', uuid(params.id)), uuid(params.id), (await upload(req)).bytes));
