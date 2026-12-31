import { owner } from '@/lib/http.ts';
import { lastPromotion } from '@/lib/promotions.ts';

export const GET = owner(async ({ user }) => lastPromotion(user));
