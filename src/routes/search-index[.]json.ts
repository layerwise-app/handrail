import { createFileRoute } from '@tanstack/react-router';
import { indexResponse } from '~/server/http';

export const Route = createFileRoute('/search-index.json')({
  server: { handlers: { GET: ({ request }) => indexResponse(request) } }
});
