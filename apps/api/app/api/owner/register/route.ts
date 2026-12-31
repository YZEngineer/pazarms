import { register } from '@/lib/auth.ts';
import { open, sellerArea } from '@/lib/http.ts';

export const POST = open(({ req }) => register(req, sellerArea(req)));
