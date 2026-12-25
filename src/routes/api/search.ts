import { createFileRoute } from '@tanstack/react-router';
import { saveSearch } from '~/server/forms';

export const Route = createFileRoute('/api/search')({
  server: {
    handlers: {
      POST: async ({ request }) => {
        await saveSearch(await request.json().catch(() => null), request);
        return new Response(null, { status: 204 });
      }
    }
  }
});
