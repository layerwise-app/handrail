import { createFileRoute } from '@tanstack/react-router';
import { feedResponse } from '~/server/http';

export const Route = createFileRoute('/changelog/feed.xml')({
  server: { handlers: { GET: () => feedResponse() } }
});
