import { createFileRoute } from '@tanstack/react-router';
import { siteUrl } from '~/lib/site';

// The studio and the API stay out of search. Pages that shouldn't show in
// results, like sign-in and draft previews, use `seo({ noindex: true })`.
export const Route = createFileRoute('/robots.txt')({
  server: {
    handlers: {
      GET: () =>
        new Response(
          [
            'User-agent: *',
            'Disallow: /api/',
            'Disallow: /dashboard',
            'Disallow: /search',
            '',
            `Sitemap: ${siteUrl('/sitemap.xml')}`,
            ''
          ].join('\n'),
          { headers: { 'content-type': 'text/plain; charset=utf-8' } }
        )
    }
  }
});
