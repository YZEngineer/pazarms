import { owner } from '@/lib/http.ts';

export const GET = owner(async ({ user }) => ({ fullName: user.fullName, email: user.email }));
