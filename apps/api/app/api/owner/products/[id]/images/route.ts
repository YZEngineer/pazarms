import { owner, upload, uuid } from '@/lib/http.ts';
import { addImage } from '@/lib/products.ts';

export const POST = owner<{ id: string }>(async ({ req, user, params }) => addImage(user, uuid(params.id), (await upload(req)).bytes));
