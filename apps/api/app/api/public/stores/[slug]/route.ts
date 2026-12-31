import { publicStore } from '@/lib/catalog.ts';
import { open } from '@/lib/http.ts';

export const GET = open<{ slug: string }>(({ params }) => publicStore(params.slug));
