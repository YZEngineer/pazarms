import { reader } from '@/lib/http.ts';
import { exportProducts } from '@/lib/v1.ts';

export const GET = reader(({ query }) => exportProducts(query));
