import { login } from '@/lib/auth.ts';
import { open } from '@/lib/http.ts';

export const POST = open(({ req }) => login(req, 'admin'));
