import { owner, uuid } from '@/lib/http.ts';
import { promote } from '@/lib/promotions.ts';

export const POST = owner<{ id: string }>(async ({ user, params }) => promote(user, uuid(params.id)));
