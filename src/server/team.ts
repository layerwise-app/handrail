import { and, eq, gt, isNull } from 'drizzle-orm';
import { hashPassword } from 'better-auth/crypto';
import { db } from '~/db';
import { account, invite, user } from '~/db/schema';
import { auth, isOwnerEmail } from '~/lib/auth';
import { InputError, text } from '~/studio/input';
import type { Actor } from '~/studio/types';
import { digest } from './store';

/** The signed-in teammate behind a request, or null. Every studio check starts here. */
export async function getActor(headers: Headers): Promise<Actor | null> {
  const found = await auth.api.getSession({ headers });
  if (!found) return null;
  // Read the role fresh, so removing someone works right away.
  const [person] = await db.select().from(user).where(eq(user.id, found.user.id));
  if (!person || person.banned) return null;
  const { id, name, email } = person;
  if (person.emailVerified && isOwnerEmail(email)) {
    if (person.role !== 'owner')
      await db.update(user).set({ role: 'owner' }).where(eq(user.id, id));
    return { id, name: name || email.split('@')[0]!, email, role: 'owner' };
  }
  if (person.role !== 'owner' && person.role !== 'writer') return null;
  return { id, name: name || email.split('@')[0]!, email, role: person.role };
}

/** An invitation that can still be used. */
export async function findInvite(token: string) {
  const [row] = await db
    .select()
    .from(invite)
    .where(
      and(
        eq(invite.tokenHash, await digest(token)),
        isNull(invite.usedAt),
        gt(invite.expiresAt, new Date())
      )
    );
  return row ?? null;
}

/** Uses an invitation once and makes the account it was for. */
export async function acceptInvite(input: unknown): Promise<{ email: string }> {
  const token = text(input, 'token', { min: 1 });
  const name = text(input, 'name', { max: 80, min: 1 });
  const password = text(input, 'password', { max: 128 });
  if (password.length < 8)
    throw new InputError('Use a password with 8 or more characters.');
  const hash = await hashPassword(password);
  const now = new Date();
  // Only 1 request can move `used_at` from empty to set.
  const [row] = await db
    .update(invite)
    .set({ usedAt: now })
    .where(
      and(
        eq(invite.tokenHash, await digest(token)),
        isNull(invite.usedAt),
        gt(invite.expiresAt, now)
      )
    )
    .returning();
  if (!row)
    throw new InputError('This invitation was used or has expired. Ask an owner for a new one.');
  const [existing] = await db.select().from(user).where(eq(user.email, row.email));
  const id = existing?.id ?? crypto.randomUUID();
  await db.batch([
    db
      .insert(user)
      .values({ id, name, email: row.email, emailVerified: true, role: row.role })
      .onConflictDoUpdate({
        target: user.id,
        set: { name, role: row.role, emailVerified: true, updatedAt: now }
      }),
    db
      .delete(account)
      .where(and(eq(account.userId, id), eq(account.providerId, 'credential'))),
    db.insert(account).values({
      id: crypto.randomUUID(),
      accountId: id,
      providerId: 'credential',
      userId: id,
      password: hash,
      createdAt: now,
      updatedAt: now
    })
  ]);
  return { email: row.email };
}
