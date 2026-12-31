import { admin, noContent, uuid } from '@/lib/http.ts';
import { removeStore } from '@/lib/products.ts';

export const DELETE = admin<{ id: string }>(async ({ params }) => { await removeStore(uuid(params.id)); return noContent(); });
