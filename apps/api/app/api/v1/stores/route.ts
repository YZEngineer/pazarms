import { reader } from '@/lib/http.ts';
import { exportStores } from '@/lib/v1.ts';

export const GET = reader(({ query }) => exportStores(query));
