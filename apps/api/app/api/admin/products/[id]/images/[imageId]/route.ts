import { admin, noContent, uuid } from '@/lib/http.ts';
import { ownerOf, removeImage } from '@/lib/products.ts';

export const DELETE = admin<{ id: string; imageId: string }>(async ({ params }) => { await removeImage(await ownerOf('product', uuid(params.id)), uuid(params.id), params.imageId); return noContent(); });
