import { openapi } from '@/lib/openapi.ts';

export const GET = () => Response.json(openapi);
export const dynamic = 'force-dynamic';
