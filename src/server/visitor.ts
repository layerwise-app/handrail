import { lt, sql } from 'drizzle-orm';
import { db } from '~/db';
import { counter } from '~/db/schema';
import { config } from '~/handrail.config';
import { getMeta, readOrRecover } from './store';

let secret: string | null = null;

/**
 * Tells visitors apart without cookies and without keeping an address: a keyed
 * hash of the address and browser. The key never leaves the database.
 */
export async function visitorKey(request: Request): Promise<string> {
  secret ??= await readOrRecover(
    () => getMeta('visitor_secret'),
    (value) => !value
  );
  const encoder = new TextEncoder();
  const key = await crypto.subtle.importKey(
    'raw',
    encoder.encode(secret ?? 'handrail'),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const headers = request.headers;
  const signature = await crypto.subtle.sign(
    'HMAC',
    key,
    encoder.encode(
      [
        headers.get('cf-connecting-ip') ?? '',
        headers.get('user-agent') ?? '',
        headers.get('accept-language') ?? ''
      ].join('\n')
    )
  );
  return [...new Uint8Array(signature).slice(0, 16)]
    .map((byte) => byte.toString(16).padStart(2, '0'))
    .join('');
}

/** Counts 1 more under `key` and says whether that's still within the limit. */
export async function withinLimit(
  key: string,
  limit: number,
  windowMs: number
): Promise<boolean> {
  const now = Date.now();
  const expiresAt = new Date(now + windowMs);
  const [row] = await db
    .insert(counter)
    .values({ key, count: 1, expiresAt })
    .onConflictDoUpdate({
      target: counter.key,
      set: {
        count: sql`case when ${counter.expiresAt} < ${now} then 1 else ${counter.count} + 1 end`,
        expiresAt: sql`case when ${counter.expiresAt} < ${now} then ${expiresAt.getTime()} else ${counter.expiresAt} end`
      }
    })
    .returning({ count: counter.count });
  // Nothing runs on a schedule, so a new counter sweeps up the old ones.
  if (row!.count === 1)
    await db.delete(counter).where(lt(counter.expiresAt, new Date(now)));
  return row!.count <= limit;
}

export const HOUR = 60 * 60 * 1000;

/**
 * What may be saved from a search: null when it looks like an email address,
 * an order number, a phone number, or a link.
 */
export function savableQuery(input: string): string | null {
  const query = input.replace(/\s+/g, ' ').trim().toLowerCase();
  if (query.length < 2 || query.length > 80) return null;
  if (/@|\(at\)|\[at\]|\bat\s+\S+\s+dot\b|%40/.test(query)) return null;
  if (/https?:|www\./.test(query)) return null;
  if (config.orderNumber.test(input)) return null;
  if (/\d{6,}/.test(query.replace(/[\s().+-]/g, ''))) return null;
  return query;
}
