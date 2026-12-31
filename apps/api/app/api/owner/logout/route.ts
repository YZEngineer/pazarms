import { logout } from '@/lib/auth.ts';
import { open, sellerArea } from '@/lib/http.ts';

export const POST = open(({ req }) => logout(req, sellerArea(req)));
