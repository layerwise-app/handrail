import { createFileRoute } from '@tanstack/react-router';
import { shareResponse } from '~/server/share';

export const Route = createFileRoute('/share/$')({
  server: { handlers: { GET: ({ params }) => shareResponse(params._splat ?? '') } }
});
