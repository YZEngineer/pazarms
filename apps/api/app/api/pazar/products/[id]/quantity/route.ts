import { json, owner, uuid } from '@/lib/http.ts';
import { changeQuantity } from '@/lib/products.ts';

export const PATCH = owner<{ id: string }>(async ({ req, user, params }) => changeQuantity(user, uuid(params.id), await json(req)));
