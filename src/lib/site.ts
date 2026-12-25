import { createIsomorphicFn } from '@tanstack/react-start';
import { getRequestUrl } from '@tanstack/react-start/server';
import { config } from '~/handrail.config';

type Site = {
  name: string;
  description: string;
  /** The address search engines should index. Empty uses the address each visitor opened. */
  url: string;
  /** Share image for pages without their own. */
  image: string;
  imageAlt: string;
  /** The `content` of Google Search Console's HTML tag, if it's used. */
  googleSiteVerification: string;
};

/** What search engines and link previews read about this site. The words come from handrail.config.ts. */
export const site: Site = {
  name: config.siteName,
  description: config.description,
  url: config.url,
  image: '/share/home.png',
  imageAlt: `${config.siteName}, set in large type on warm paper`,
  googleSiteVerification: ''
};

/** Fixed pages in `/sitemap.xml`. Articles and changelog entries are added from the database. */
export const sitemapPaths: string[] = [
  '/',
  ...(config.parts.changelog ? ['/changelog'] : []),
  ...(config.parts.contact ? ['/contact'] : [])
];

const requestOrigin = createIsomorphicFn()
  .server(() => getRequestUrl().origin)
  .client(() => window.location.origin);

/** Absolute URL for a path or a `public/` file on this site. */
export function siteUrl(path = '/'): string {
  return new URL(path, site.url || requestOrigin()).toString();
}
