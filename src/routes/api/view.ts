import { createFileRoute } from '@tanstack/react-router';
import { saveView } from '~/server/forms';

export const Route = createFileRoute('/api/view')({
  server: {
    handlers: {
      POST: async ({ request }) => {
        await saveView(await request.json().catch(() => null), request);
        return new Response(null, { status: 204 });
      }
    }
  }
});
