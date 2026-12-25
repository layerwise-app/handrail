import { createFileRoute } from '@tanstack/react-router';
import { contactResponse } from '~/server/http';

export const Route = createFileRoute('/api/contact')({
  server: { handlers: { POST: ({ request }) => contactResponse(request) } }
});
