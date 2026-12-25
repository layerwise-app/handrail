import { createFileRoute } from '@tanstack/react-router';
import { markdownResponse } from '~/server/http';

export const Route = createFileRoute('/developers/{$slug}.md')({
  server: { handlers: { GET: ({ params }) => markdownResponse(params.slug, 'developer') } }
});
