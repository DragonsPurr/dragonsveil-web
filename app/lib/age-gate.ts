import 'server-only';
import { cookies } from 'next/headers';
import { AGE_GATE_COOKIE } from '@/app/lib/age-gate-cookie';

/**
 * Whether the visitor has confirmed they are an adult, for the NSFW shop and portfolio sections.
 * Check this in each page or route that serves NSFW content, not in a layout: layouts are not
 * re-rendered on client navigation, so a check there can be skipped.
 */
export async function isAgeConfirmed(): Promise<boolean> {
  const store = await cookies();
  return store.get(AGE_GATE_COOKIE)?.value === '1';
}
