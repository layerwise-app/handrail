import { beforeEach, expect, test, vi } from 'vitest';
import { db } from '~/db';
import { article, change, meta, search, searchOpen, section, synonym, version } from '~/db/schema';
import { indexResponse, sitemapResponse } from '~/server/http';
import { getArticle, getChanges, getContents, getHome, getSearchResults, getShell } from '~/server/public';
import type { SearchIndex } from '~/search/engine';
import { eq, inArray } from 'drizzle-orm';
import { ada, as, request } from './helpers';
import { fault, statements } from './worker';

/** What `pnpm sample:reset` does while the server keeps running. */
async function clearDatabase() {
  await db.update(article).set({ publishedVersionId: null });
  for (const table of [searchOpen, search, version, article, section, synonym, change, meta])
    await db.delete(table);
}
const loseIndex = () =>
  db.delete(meta).where(inArray(meta.key, ['index', 'index_version', 'related']));
const isIndexSaved = async () =>
  (await db.select().from(meta).where(eq(meta.key, 'index'))).length === 1;
const indexed = async () =>
  ((await (await indexResponse(request('/search-index.json'))).json()) as SearchIndex).articles?.length;

beforeEach(async () => {
  fault.matches = undefined;
  await getShell();
});

test('A cleared database fills itself again without a restart, whatever is opened first', async () => {
  const opened: Record<string, () => Promise<unknown>> = {
    home: async () => {
      // A page loads its frame and its content at the same time.
      const [shell, home] = await Promise.all([getShell(), getHome()]);
      expect(shell.contents).toHaveLength(7);
      expect(shell.indexVersion).not.toBe('');
      expect(home.changes).toHaveLength(4);
    },
    contents: async () => expect(await getContents()).toHaveLength(7),
    article: async () => expect((await getArticle('connect-to-wifi', 'help')).type).toBe('found'),
    changelog: async () => expect(await getChanges()).toHaveLength(12),
    search: async () => expect((await getSearchResults('wifi')).hits.length).toBeGreaterThan(0),
    index: async () => expect(await indexed()).toBe(48),
    sitemap: async () =>
      expect((await (await sitemapResponse()).text()).match(/<loc>/g)?.length).toBeGreaterThan(60),
    studio: async () => expect(await as(ada)('listGaps')).toEqual([])
  };
  for (const [name, open] of Object.entries(opened)) {
    await clearDatabase();
    await open();
    expect(await getContents(), name).toHaveLength(7);
    expect(await isIndexSaved(), name).toBe(true);
  }
});

test('A missing index is built again, and search never breaks', async () => {
  for (const open of [
    getShell,
    () => getSearchResults('wifi'),
    indexed,
    () => getArticle('connect-to-wifi', 'help')
  ]) {
    await loseIndex();
    await open();
    expect(await isIndexSaved()).toBe(true);
  }
});

test('When saving the index fails after the content is in, pages and search still work, and the next reader fixes it', async () => {
  const log = vi.spyOn(console, 'error').mockImplementation(() => {});
  await clearDatabase();
  fault.matches = (sql, values) => /insert into "?meta/i.test(sql) && values.includes('index');
  expect((await getShell()).contents).toHaveLength(7);
  expect((await getSearchResults('wifi')).hits.length).toBeGreaterThan(0);
  expect(await indexed()).toBe(48);
  expect(await isIndexSaved()).toBe(false);
  expect(log).toHaveBeenCalled();
  fault.matches = undefined;
  expect((await getShell()).indexVersion).not.toBe('');
  expect(await isIndexSaved()).toBe(true);
  log.mockRestore();
});

test('A page view on a healthy site asks nothing extra', async () => {
  statements.length = 0;
  await getShell();
  // Sections, their articles, and the version of the index.
  expect(statements).toHaveLength(3);
  statements.length = 0;
  await getChanges();
  expect(statements).toHaveLength(1);
});

test('Content that was deleted on purpose stays deleted', async () => {
  await db.delete(change);
  expect(await getChanges()).toEqual([]);
});

test('An index asked for by an old version isn’t kept for a year', async () => {
  const { indexVersion } = await getShell();
  const cached = async (v: string) =>
    (await indexResponse(request(`/search-index.json?v=${v}`))).headers.get('cache-control');
  expect(await cached(indexVersion)).toContain('31536000');
  expect(await cached('old')).toContain('max-age=60');
});
