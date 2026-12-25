import { beforeAll, expect, test } from 'vitest';
import { getArticle, getSearchResults } from '~/server/public';
import { ada, as, ben, bySlug, start } from './helpers';

beforeAll(start);
const isMoved = (path: string) => ({ type: 'moved', path });

test('2 people saving the same article: the second is asked, and both copies survive', async () => {
  const { article } = await as(ada)('getArticle', { id: (await bySlug('slow-water-flow')).id });
  const first = await as(ada)('saveArticle', { ...article, body: 'From Ada.\n' });
  expect(first.type).toBe('saved');
  const second = await as(ben)('saveArticle', { ...article, body: 'From Ben.\n' });
  if (second.type !== 'conflict') throw new Error('Expected a conflict');
  expect(second.theirs).toMatchObject({ body: 'From Ada.\n', updatedBy: 'Ada' });
  expect((await bySlug('slow-water-flow')).body).toBe('From Ada.\n');
  expect((await as(ben)('getVersion', { id: second.keptId })).body).toBe('From Ben.\n');

  // Ben chooses his copy. Ada's stays in Versions.
  const chosen = await as(ben)('replaceArticle', {
    ...article, body: 'From Ben.\n', revision: second.theirs.revision
  });
  expect(chosen.type).toBe('saved');
  expect((await bySlug('slow-water-flow')).body).toBe('From Ben.\n');
  const versions = await as(ada)('listVersions', { id: article.id });
  const bodies = await Promise.all(versions.map(({ id }) => as(ada)('getVersion', { id })));
  expect(bodies.map((version) => version.body)).toContain('From Ada.\n');
});

test('2 saves at the same moment: exactly 1 wins', async () => {
  const { article } = await as(ada)('getArticle', { id: (await bySlug('leaks-and-drips')).id });
  const results = await Promise.all([
    as(ada)('saveArticle', { ...article, summary: 'A' }),
    as(ben)('saveArticle', { ...article, summary: 'B' })
  ]);
  expect(results.map((result) => result.type).sort()).toEqual(['conflict', 'saved']);
});

test('Readers see an edit only after Publish, and nobody publishes words they didn’t see', async () => {
  const call = as(ada);
  const { article } = await call('getArticle', { id: (await bySlug('factory-reset')).id });
  const saved = await call('saveArticle', { ...article, body: 'Hold the **quokka** button.\n' });
  if (saved.type !== 'saved') throw new Error('Expected a save');
  expect(JSON.stringify(await getArticle('factory-reset', 'help'))).not.toContain('quokka');
  expect((await getSearchResults('quokka')).hits).toHaveLength(0);
  await expect(call('publishArticle', { id: article.id, revision: article.revision })).rejects.toThrow('Someone else');
  await call('publishArticle', { id: article.id, revision: saved.revision });
  expect(JSON.stringify(await getArticle('factory-reset', 'help'))).toContain('quokka');
  expect((await getSearchResults('quokka')).hits[0]?.article.p).toBe('/help/factory-reset');

  // And back to the first version.
  const versions = await call('listVersions', { id: article.id });
  const restored = await call('restoreVersion', { id: versions.at(-1)!.id, revision: saved.revision });
  expect(restored.type).toBe('saved');
  expect((await bySlug('factory-reset')).body).toBe(article.body);
});

async function rename(id: string, slug: string) {
  const { article } = await as(ada)('getArticle', { id });
  const saved = await as(ada)('saveArticle', { ...article, slug });
  if (saved.type !== 'saved') throw new Error('Expected a save');
  await as(ada)('publishArticle', { id, revision: saved.revision });
}

test('Old addresses lead straight to the new one, without chains or loops', async () => {
  const { id } = await bySlug('recycle-old-filters');
  await rename(id, 'recycling');
  expect(await getArticle('recycle-old-filters', 'help')).toEqual(isMoved('/help/recycling'));
  await rename(id, 'recycle');
  for (const old of ['recycle-old-filters', 'recycling'])
    expect(await getArticle(old, 'help')).toEqual(isMoved('/help/recycle'));
  // Back to the first address: it's a page again, not a redirect to itself.
  await rename(id, 'recycle-old-filters');
  expect((await getArticle('recycle-old-filters', 'help')).type).toBe('found');
  for (const old of ['recycling', 'recycle'])
    expect(await getArticle(old, 'help')).toEqual(isMoved('/help/recycle-old-filters'));
});

test('2 articles trading addresses still end on a page', async () => {
  const one = (await bySlug('warranty-coverage')).id;
  const two = (await bySlug('make-a-warranty-claim')).id;
  await rename(one, 'temporary');
  await rename(two, 'warranty-coverage');
  await rename(one, 'make-a-warranty-claim');
  for (const slug of ['warranty-coverage', 'make-a-warranty-claim', 'temporary']) {
    let result = await getArticle(slug, 'help');
    if (result.type === 'moved') result = await getArticle(result.path.split('/').at(-1)!, 'help');
    expect(result.type, slug).toBe('found');
  }
});

test('An address in use can’t be taken', async () => {
  const { article } = await as(ada)('getArticle', { id: (await bySlug('return-something')).id });
  await expect(as(ada)('saveArticle', { ...article, slug: 'connect-to-wifi' })).rejects.toThrow('already uses');
  const { id } = await as(ada)('createArticle', { sectionId: article.sectionId, title: 'Connect to Wi-Fi' });
  expect((await as(ada)('getArticle', { id })).article.slug).toMatch(/^connect-to-wi-?fi(-\d)?$/);
});

test('Moving an article changes the order readers see', async () => {
  const [section] = await as(ada)('tree');
  const last = section!.articles.at(-1)!;
  await as(ben)('moveArticle', { id: last.id, sectionId: section!.id, index: 0 });
  const [after] = await as(ada)('tree');
  expect(after!.articles[0]!.id).toBe(last.id);
  expect(after!.articles).toHaveLength(section!.articles.length);
});

test('Before publishing, broken links, links to drafts, and missing alt text are found', async () => {
  const call = as(ada);
  const { article } = await call('getArticle', { id: (await bySlug('know-your-parts')).id });
  const draft = await call('createArticle', { sectionId: article.sectionId, title: 'Hidden page' });
  await call('saveArticle', {
    ...article,
    body: '[a](/help/nowhere) [b](/help/hidden-page) [c](#nothing) [d](/help/connect-the-hoses)\n\n![](photo:drip)\n'
  });
  const kinds = (await call('checkArticle', { id: article.id })).map((problem) => problem.kind).sort();
  expect(kinds).toEqual(['alt', 'broken', 'broken', 'unpublished']);
  await call('deleteArticle', { id: draft.id });
});
