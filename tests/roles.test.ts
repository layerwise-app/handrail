import { eq } from 'drizzle-orm';
import { beforeAll, expect, test } from 'vitest';
import { db } from '~/db';
import { invite, user } from '~/db/schema';
import { auth } from '~/lib/auth';
import { acceptInvite, findInvite, getActor } from '~/server/team';
import { ops, runOp, type OpName } from '~/studio/ops';
import { ada, as, ben, start } from './helpers';
import { outbox, writes } from './worker';

const names = Object.keys(ops) as OpName[];
const ownerOnly = ['listPeople', 'invitePerson', 'revokeInvite', 'setRole', 'removePerson', 'getSettings'];

beforeAll(start);

test('Every studio function refuses someone who isn’t signed in, before touching data', async () => {
  for (const name of names) {
    const before = writes.length;
    await expect(runOp(name, {}, null), name).rejects.toThrow('Sign in');
    expect(writes.length, name).toBe(before);
  }
});

test('Every studio function refuses a role it doesn’t know', async () => {
  for (const name of names)
    for (const role of ['user', 'admin', 'removed', ''])
      await expect(runOp(name, {}, { ...ben, role: role as 'writer' }), `${name} ${role}`).rejects.toThrow('Only an owner');
});

test('Writers can’t reach people or settings; everything else is theirs', async () => {
  expect(names.filter((name) => ops[name].role === 'owner').sort()).toEqual([...ownerOnly].sort());
  for (const name of names) {
    const error = await runOp(name, {}, ben).then(
      () => '',
      (failure: Error) => failure.message
    );
    if (ownerOnly.includes(name)) expect(error, name).toBe('Only an owner can do this.');
    else expect(error, name).not.toBe('Only an owner can do this.');
  }
});

test('Names that aren’t studio functions do nothing', async () => {
  for (const name of ['constructor', 'toString', '__proto__', 'nope'])
    await expect(runOp(name, {}, ada)).rejects.toThrow('Unknown request');
});

async function session(email: string, password: string) {
  const response = await auth.api.signInEmail({ body: { email, password }, asResponse: true });
  const cookie = response.headers.getSetCookie().map((item) => item.split(';')[0]).join('; ');
  return new Headers({ cookie });
}

test('An invitation works once, for the role it names, and expires', async () => {
  const call = as(ada);
  const { link } = await call('invitePerson', { email: 'Cleo@Example.com', role: 'writer' });
  const token = link.split('/').at(-1)!;
  expect(outbox.at(-1)).toMatchObject({ to: 'cleo@example.com' });
  expect(outbox.at(-1)!.text).toContain(link);
  expect(JSON.stringify(await db.select().from(invite))).not.toContain(token);
  expect((await findInvite(token))?.role).toBe('writer');

  const join = { token, name: 'Cleo', password: 'long enough' };
  const tries = await Promise.allSettled([acceptInvite(join), acceptInvite(join)]);
  expect(tries.filter((item) => item.status === 'fulfilled')).toHaveLength(1);
  await expect(acceptInvite(join)).rejects.toThrow('used or has expired');

  const headers = await session('cleo@example.com', 'long enough');
  expect(await getActor(headers)).toMatchObject({ role: 'writer', name: 'Cleo' });

  // Removing someone works on the next request.
  const { people } = await call('listPeople');
  const cleo = people.find((person) => person.email === 'cleo@example.com')!;
  await call('setRole', { id: cleo.id, role: 'owner' });
  expect((await getActor(headers))?.role).toBe('owner');
  await call('removePerson', { id: cleo.id });
  expect(await getActor(headers)).toBeNull();

  const second = await call('invitePerson', { email: 'dan@example.com', role: 'writer' });
  await db.update(invite).set({ expiresAt: new Date(Date.now() - 1000) }).where(eq(invite.email, 'dan@example.com'));
  await expect(acceptInvite({ ...join, token: second.link.split('/').at(-1) })).rejects.toThrow('expired');
  const third = await call('invitePerson', { email: 'dan@example.com', role: 'writer' });
  const days = ((await findInvite(third.link.split('/').at(-1)!))!.expiresAt.getTime() - Date.now()) / 86_400_000;
  expect(days).toBeCloseTo(7, 1);
});

test('Nobody can sign up on their own', async () => {
  await expect(
    auth.api.signUpEmail({ body: { name: 'Eve', email: 'eve@example.com', password: 'long enough' } })
  ).rejects.toThrow();
  const before = outbox.length;
  await auth.api.sendVerificationOTP({ body: { email: 'eve@example.com', type: 'sign-in' } });
  expect(outbox.length).toBe(before);
  expect(await db.select().from(user).where(eq(user.email, 'eve@example.com'))).toHaveLength(0);
});
