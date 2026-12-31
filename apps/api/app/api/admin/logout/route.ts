import { logout } from '@/lib/auth.ts';
import { open } from '@/lib/http.ts';

export const POST = open(({ req }) => logout(req, 'admin'));
