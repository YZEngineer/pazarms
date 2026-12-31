import { saveCategory } from '@/lib/categories.ts';
import { admin, json } from '@/lib/http.ts';

export const POST = admin(async ({ req }) => saveCategory(null, await json(req)));
