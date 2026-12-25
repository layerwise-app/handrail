import { createFileRoute } from '@tanstack/react-router';
import { saveUpload } from '~/server/media';
import { getActor } from '~/server/team';
import { InputError } from '~/studio/input';

export const Route = createFileRoute('/api/studio/media')({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const actor = await getActor(request.headers);
        if (!actor) return Response.json({ error: 'Sign in to add pictures.' }, { status: 401 });
        try {
          return Response.json(await saveUpload(await request.formData(), actor));
        } catch (error) {
          if (error instanceof InputError)
            return Response.json({ error: error.message }, { status: 422 });
          throw error;
        }
      }
    }
  }
});
