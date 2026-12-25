import { beforeAll, expect, test } from 'vitest';
import { db } from '~/db';
import { article } from '~/db/schema';
import { getArticle } from '~/server/public';
import { readZip } from '~/server/zip';
import { ada, as, bySlug, start } from './helpers';

beforeAll(start);
const call = as(ada);

const snapshot = async () =>
  (await db.select().from(article))
    .map(({ slug, title, summary, body, sectionId, position }) => ({ slug, title, summary, body, sectionId, position }))
    .sort((a, b) => a.slug.localeCompare(b.slug));

test('An export brings every article back, word for word', async () => {
  const before = await snapshot();
  const { base64 } = await call('exportAll');
  const files = await readZip(Uint8Array.from(Buffer.from(base64, 'base64')));
  expect(files.filter((file) => file.name.startsWith('articles/'))).toHaveLength(48);
  expect(files.filter((file) => file.name.startsWith('changelog/'))).toHaveLength(12);
  const markdown = files.filter((file) => file.name.startsWith('articles/'));

  // Importing over the same articles changes nothing.
  expect((await call('previewImport', { files: markdown })).every((item) => item.action === 'same')).toBe(true);

  // Into an empty studio, it makes the same articles again, as drafts.
  await db.delete(article);
  const plan = await call('previewImport', { files: markdown });
  expect(plan.every((item) => item.action === 'new')).toBe(true);
  expect(await snapshot()).toHaveLength(0);
  expect(await call('applyImport', { files: markdown })).toEqual({ added: 48, changed: 0 });
  const after = await snapshot();
  const { writeMarkdown } = await import('~/markdown/write');
  const { parseMarkdown } = await import('~/markdown/parse');
  const tidy = (rows: typeof before) => rows.map((row) => ({ ...row, body: writeMarkdown(parseMarkdown(row.body)) }));
  expect(tidy(after)).toEqual(tidy(before));
  expect(await getArticle('fit-the-tap-sensor', 'help')).toEqual({ type: 'missing' });
});

test('The preview says what would happen before it does', async () => {
  const { body } = await bySlug('fit-the-tap-sensor');
  const files = [
    { name: 'fit-the-tap-sensor.md', text: `---\ntitle: Fit the Tap Sensor\nslug: fit-the-tap-sensor\n---\n\n${body}\nOne more line.\n` },
    { name: 'plain.md', text: '# A plain file\n\nWith words.\n' },
    { name: 'none.md', text: 'No title here.' }
  ];
  const plan = await call('previewImport', { files });
  expect(plan.map((item) => item.action)).toEqual(['change', 'new', 'problem']);
  expect((await bySlug('fit-the-tap-sensor')).body).toBe(body);
});
