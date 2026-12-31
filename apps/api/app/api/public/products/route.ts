import { publicProducts } from '@/lib/catalog.ts';
import { open } from '@/lib/http.ts';

export const GET = open(async ({ query }) => publicProducts(query));
