import { eq } from 'drizzle-orm';
import { db } from '~/db';
import { article, user } from '~/db/schema';
import { ensureReady } from '~/server/store';
import { runOp, type OpInput, type OpName, type OpOutput } from '~/studio/ops';
import type { Actor } from '~/studio/types';

export const ada: Actor = { id: 'ada', name: 'Ada', email: 'ada@example.com', role: 'owner' };
export const ben: Actor = { id: 'ben', name: 'Ben', email: 'ben@example.com', role: 'writer' };

export async function start() {
  await ensureReady();
  await db.insert(user).values(
    [ada, ben].map(({ id, name, email, role }) => ({ id, name, email, role, emailVerified: true }))
  );
}

export const as =
  (actor: Actor | null) =>
  <K extends OpName>(name: K, input?: OpInput<K>) =>
    runOp(name, input, actor) as Promise<OpOutput<K>>;

export async function bySlug(slug: string) {
  const [row] = await db.select().from(article).where(eq(article.slug, slug));
  if (!row) throw new Error(`No article ${slug}`);
  return row;
}

export const request = (path = '/', init: RequestInit = {}) =>
  new Request(`https://help.test${path}`, {
    ...init,
    headers: { 'user-agent': 'Tests', 'cf-connecting-ip': '203.0.113.7', ...init.headers }
  });

export function form(values: Record<string, string>) {
  const data = new FormData();
  for (const [name, value] of Object.entries(values)) data.set(name, value);
  return data;
}
