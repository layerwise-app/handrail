import { createServerFn } from '@tanstack/react-start';
import { getRequest } from '@tanstack/react-start/server';
import { saveSearch } from './forms';
import {
  getArticle,
  getChange,
  getChanges,
  getHome,
  getPreview,
  getSearchResults,
  getShell
} from './public';

/* What public pages load. None of these can return a draft; see public.ts. */

export const loadShell = createServerFn({ method: 'GET' }).handler(() => getShell());

export const loadHome = createServerFn({ method: 'GET' }).handler(() => getHome());

export const loadArticle = createServerFn({ method: 'GET' })
  .validator((input: { slug: string; kind: 'help' | 'developer' }) => ({
    slug: String(input.slug).slice(0, 100),
    kind: input.kind === 'developer' ? ('developer' as const) : ('help' as const)
  }))
  .handler(({ data }) => getArticle(data.slug, data.kind));

export const loadPreview = createServerFn({ method: 'GET' })
  .validator((input: { token: string }) => ({ token: String(input.token) }))
  .handler(({ data }) => getPreview(data.token));

export const loadChanges = createServerFn({ method: 'GET' })
  .validator((input: { limit?: number }) => ({ limit: input.limit }))
  .handler(({ data }) => getChanges(data.limit));

export const loadChange = createServerFn({ method: 'GET' })
  .validator((input: { slug: string }) => ({ slug: String(input.slug).slice(0, 100) }))
  .handler(({ data }) => getChange(data.slug));

export const loadResults = createServerFn({ method: 'GET' })
  .validator((input: { query: string }) => ({ query: String(input.query).slice(0, 120) }))
  .handler(async ({ data }) => {
    const found = await getSearchResults(data.query);
    // This page also works without JavaScript, so the server does the counting.
    const request = getRequest();
    if (!/bot|crawl|spider|slurp/i.test(request.headers.get('user-agent') ?? 'bot'))
      await saveSearch({ query: data.query, results: found.hits.length }, request).catch(() => {});
    return found;
  });
