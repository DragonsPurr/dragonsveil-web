'use server';

import { cookies } from 'next/headers';
import { AGE_GATE_COOKIE, AGE_GATE_MAX_AGE_SECONDS } from '@/app/lib/age-gate-cookie';

/** Remembers the visitor's 18+ confirmation. Setting a cookie re-renders the current page. */
export async function confirmAge(): Promise<void> {
  const store = await cookies();
  store.set(AGE_GATE_COOKIE, '1', {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: AGE_GATE_MAX_AGE_SECONDS,
  });
}
