import { createFileRoute } from '@tanstack/react-router';
import { serveMedia } from '~/server/media';
import { getActor } from '~/server/team';

export const Route = createFileRoute('/media/$')({
  server: {
    handlers: {
      GET: ({ request, params }) =>
        serveMedia(params._splat ?? '', request, () => getActor(request.headers))
    }
  }
});
