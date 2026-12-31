import { noContent, owner, uuid } from '@/lib/http.ts';
import { removeImage } from '@/lib/products.ts';

export const DELETE = owner<{ id: string; imageId: string }>(async ({ user, params }) => { await removeImage(user, uuid(params.id), params.imageId); return noContent(); });
