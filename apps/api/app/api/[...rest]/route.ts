import { notFound, open } from '@/lib/http.ts';

const missing = open(async () => { throw notFound(); });
export { missing as GET, missing as POST, missing as PUT, missing as PATCH, missing as DELETE };
