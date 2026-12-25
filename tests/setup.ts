import { vi } from 'vitest';

// Addresses come from the request on a real server.
vi.mock('~/lib/site', async () => ({
  site: { name: 'Tidewell Help', description: '', url: 'https://help.test', image: '', imageAlt: '' },
  sitemapPaths: ['/', '/changelog', '/contact'],
  siteUrl: (path = '/') => new URL(path, 'https://help.test').toString()
}));
