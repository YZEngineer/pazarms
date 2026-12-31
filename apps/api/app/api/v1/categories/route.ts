import { categories } from '@/lib/catalog.ts';
import { reader } from '@/lib/http.ts';

export const GET = reader(() => categories());
