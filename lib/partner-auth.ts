import type {NextRequest} from 'next/server';
import {timingSafeMatch} from '@/lib/session-auth';

/*
 * PARTNER_API_KEYS="acme:<key>,otherbrand:<key>"
 * One key per business, at least 24 characters. Remove an entry to revoke it.
 */
export function getPartner(req: NextRequest): string | null {
  const header = req.headers.get('authorization') || '';
  const provided = header.toLowerCase().startsWith('bearer ')
    ? header.slice(7).trim()
    : '';
  if (!provided) return null;
  for (const entry of (process.env.PARTNER_API_KEYS || '').split(',')) {
    const [name, key] = entry.trim().split(':');
    if (/^[a-z0-9-]{2,30}$/.test(name || '') && key && key.length >= 24) {
      if (timingSafeMatch(key, provided)) return name;
    }
  }
  return null;
}
