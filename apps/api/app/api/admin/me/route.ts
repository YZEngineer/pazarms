import { admin } from '@/lib/http.ts';

export const GET = admin(async ({ user }) => ({ fullName: user.fullName, email: user.email }));
