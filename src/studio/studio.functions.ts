import { createServerFn } from '@tanstack/react-start';
import { getRequestHeaders } from '@tanstack/react-start/server';
import { getActor } from '~/server/team';
import { InputError } from './input';
import { runOp } from './ops';

/**
 * The only door into the studio. It finds out who is asking and checks their
 * role before any studio function runs. Results travel as JSON.
 */
export const studioCall = createServerFn({ method: 'POST' })
  .validator((input: { name: string; input?: unknown }) => ({
    name: String(input?.name),
    input: input?.input as object | undefined
  }))
  .handler(async ({ data }): Promise<{ ok: true; json: string } | { ok: false; error: string }> => {
    const actor = await getActor(new Headers(getRequestHeaders()));
    try {
      const result = await runOp(data.name, data.input, actor);
      return { ok: true, json: JSON.stringify(result ?? null) };
    } catch (error) {
      if (error instanceof InputError) return { ok: false, error: error.message };
      console.error(`[studio] ${data.name}`, error);
      return { ok: false, error: 'Something went wrong on our side. Try again.' };
    }
  });
