import { createFileRoute } from '@tanstack/react-router';
import { answerResponse } from '~/server/http';

export const Route = createFileRoute('/api/answer')({
  server: { handlers: { POST: ({ request }) => answerResponse(request) } }
});
