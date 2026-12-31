import { resetPassword } from '@/lib/auth.ts';
import { open, sellerArea } from '@/lib/http.ts';

export const POST = open(({ req }) => resetPassword(req, sellerArea(req)));
