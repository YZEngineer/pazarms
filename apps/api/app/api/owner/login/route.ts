import { login } from '@/lib/auth.ts';
import { open, sellerArea } from '@/lib/http.ts';

export const POST = open(({ req }) => login(req, sellerArea(req)));
