import { publicProduct } from '@/lib/catalog.ts';
import { open, uuid } from '@/lib/http.ts';

export const GET = open<{ id: string }>(({ params }) => publicProduct(uuid(params.id)));
