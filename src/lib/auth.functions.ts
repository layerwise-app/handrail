import { createServerFn } from '@tanstack/react-start';
import { getRequestHeaders } from '@tanstack/react-start/server';
import { acceptInvite, findInvite, getActor } from '~/server/team';
import { InputError } from '~/studio/input';

/** The signed-in teammate, or null. */
export const getMe = createServerFn({ method: 'GET' }).handler(() =>
  getActor(new Headers(getRequestHeaders()))
);

export const readInvite = createServerFn({ method: 'GET' })
  .validator((input: { token: string }) => input)
  .handler(async ({ data }) => {
    const invite = await findInvite(String(data.token));
    return invite ? { email: invite.email, role: invite.role } : null;
  });

export const joinTeam = createServerFn({ method: 'POST' })
  .validator((input: { token: string; name: string; password: string }) => input)
  .handler(async ({ data }) => {
    try {
      return { email: (await acceptInvite(data)).email, error: null };
    } catch (error) {
      if (error instanceof InputError) return { email: null, error: error.message };
      throw error;
    }
  });
