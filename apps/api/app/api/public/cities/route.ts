import { cities } from '@/lib/catalog.ts';
import { open } from '@/lib/http.ts';

export const GET = open(() => cities());
