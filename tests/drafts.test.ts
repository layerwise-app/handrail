import { beforeAll, expect, test } from 'vitest';
import {
  feedResponse,
  indexResponse,
  llmsResponse,
  markdownResponse,
  sitemapResponse
} from '~/server/http';
import { isPublicMedia, saveUpload, serveMedia } from '~/server/media';
import {
  getArticle,
  getChange,
  getChanges,
  getContents,
  getPreview,
  getSearchResults
} from '~/server/public';
import { shareResponse } from '~/server/share';
import { ada, as, ben, bySlug, form, request, start } from './helpers';

const secret = 'zanzibar';
const secretSlug = 'secret-plan';
let draftId = '';
let changeId = '';

/** Everything a reader can load, as text. */
async function everythingPublic(): Promise<string> {
  const contents = await getContents();
  const paths = contents.flatMap((section) => section.articles.map((item) => ({ ...item, kind: section.kind })));
  const pages = await Promise.all(paths.map((item) => getArticle(item.slug, item.kind)));
  const markdown = await Promise.all(
    paths.map(async (item) => (await markdownResponse(item.slug, item.kind)).text())
  );
  const responses = await Promise.all(
    [sitemapResponse(), feedResponse(), llmsResponse(), indexResponse(request('/search-index.json'))].map(
      async (response) => (await response).text()
    )
  );
  const changes = await getChanges();
  return JSON.stringify([
    contents,
    pages,
    markdown,
    responses,
    changes,
    await Promise.all(changes.map((change) => getChange(change.slug))),
    await getSearchResults(secret)
  ]);
}

beforeAll(async () => {
  await start();
  const call = as(ben);
  // A new article that links to published ones, so it would be "related".
  const flush = await bySlug('flush-a-new-filter');
  draftId = (await call('createArticle', { sectionId: flush.sectionId, title: `${secret} secret plan` })).id;
  await call('saveArticle', {
    id: draftId,
    revision: 1,
    title: `Flush a new filter ${secret}`,
    slug: secretSlug,
    summary: `${secret} filter flush`,
    body: `Flush the filter with ${secret}. See [flush](/help/flush-a-new-filter).\n`
  });
  // Unpublished edits to a published article.
  await call('saveArticle', {
    id: flush.id,
    revision: flush.revision,
    title: `Flush ${secret}`,
    slug: 'flush-zanzibar',
    summary: secret,
    body: `${flush.body}\n${secret} [plan](/help/${secretSlug})\n`
  });
  changeId = (await call('createChange')).id;
  await call('saveChange', {
    id: changeId, revision: 1, status: 'draft', title: secret, slug: 'zanzibar-change',
    date: '2026-12-20', type: 'Added', area: secret, summary: secret, body: secret
  });
});

test('Drafts and unpublished edits show up nowhere', async () => {
  const text = await everythingPublic();
  expect(text.length).toBeGreaterThan(100_000);
  // The words of the search itself come back as its terms; nothing else may.
  expect(text.toLowerCase().split(secret).length - 1).toBe(0);
  expect(text).not.toContain(secretSlug);
});

test('A draft’s address, its .md, and its share image don’t exist', async () => {
  for (const slug of [secretSlug, 'flush-zanzibar']) {
    expect(await getArticle(slug, 'help')).toEqual({ type: 'missing' });
    expect((await markdownResponse(slug, 'help')).status).toBe(404);
    expect((await shareResponse(`help/${slug}.png`)).status).toBe(404);
  }
  expect(await getChange('zanzibar-change')).toBeNull();
  expect((await shareResponse('changelog/zanzibar-change.png')).status).toBe(404);
});

test('A draft can’t be rated or counted', async () => {
  const { saveAnswer, saveView } = await import('~/server/forms');
  const result = await saveAnswer(form({ article: draftId, answer: 'yes' }), request());
  expect(result.ok).toBe(false);
  await saveView({ article: draftId }, request());
  const tree = await as(ada)('tree');
  expect(tree.flatMap((section) => section.articles).find((item) => item.id === draftId)?.views).toBe(0);
});

test('A preview link opens only its draft, and stops when it’s revoked', async () => {
  const call = as(ben);
  const { token } = await call('shareArticle', { id: draftId });
  expect(token).toMatch(/^[0-9a-f]{32}$/);
  expect((await getPreview(token))?.title).toContain(secret);
  expect(await getPreview('0'.repeat(32))).toBeNull();
  expect(await getPreview('')).toBeNull();
  await call('unshareArticle', { id: draftId });
  expect(await getPreview(token)).toBeNull();
});

test('Pictures in a draft are private until it’s published', async () => {
  const png = Uint8Array.from([0x89, 80, 78, 71, 13, 10, 26, 10, 0, 0, 0, 0]);
  const upload = form({ name: 'Tap', width: '480', height: '320' });
  upload.append('file', new File([png], '480.png', { type: 'image/png' }));
  const { id } = await saveUpload(upload, ben);
  const call = as(ben);
  const before = await call('getArticle', { id: draftId });
  await call('saveArticle', { ...before.article, body: `![A tap](media:${id})\n` });

  const open = (query = '', actor: typeof ben | null = null) =>
    serveMedia(`${id}/480`, request(`/media/${id}/480${query}`), async () => actor);
  expect((await open()).status).toBe(404);
  expect((await open(`?preview=${'0'.repeat(32)}`)).status).toBe(404);
  expect((await open('', ben)).status).toBe(200);
  const { token } = await call('shareArticle', { id: draftId });
  const shared = await open(`?preview=${token}`);
  expect(shared.status).toBe(200);
  expect(shared.headers.get('cache-control')).toContain('no-store');
  await call('unshareArticle', { id: draftId });
  expect((await open(`?preview=${token}`)).status).toBe(404);

  const { article } = await call('getArticle', { id: draftId });
  await call('publishArticle', { id: draftId, revision: article.revision });
  expect(await isPublicMedia(id)).toBe(true);
  expect((await open()).status).toBe(200);
  await call('unpublishArticle', { id: draftId });
  expect((await open()).status).toBe(404);
  expect(await getArticle(secretSlug, 'help')).toEqual({ type: 'missing' });
});
