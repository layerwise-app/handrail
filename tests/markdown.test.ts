import { getSchema } from '@tiptap/core';
import { expect, test } from 'vitest';
import { parseMarkdown } from '~/markdown/parse';
import { writeMarkdown } from '~/markdown/write';
import { sampleArticles, sampleChanges } from '~/server/sample';
import { baseExtensions } from '~/components/studio/schema';
import { fromDoc, toDoc, type Node } from '~/studio/doc';

const samples = [...sampleArticles(), ...sampleChanges()];

test('Markdown survives being read and written', () => {
  for (const { slug, body } of samples) {
    const once = writeMarkdown(parseMarkdown(body));
    expect(writeMarkdown(parseMarkdown(once)), slug).toBe(once);
    expect(parseMarkdown(once), slug).toEqual(parseMarkdown(body));
  }
});

test('Opening an article in the editor and saving it changes nothing', () => {
  for (const { slug, body } of samples) {
    const tidy = writeMarkdown(parseMarkdown(body));
    expect(writeMarkdown(fromDoc(toDoc(parseMarkdown(body)))), slug).toBe(tidy);
  }
});

test('The editor’s schema accepts every sample, and gives it back whole', () => {
  const schema = getSchema(baseExtensions());
  for (const { slug, body } of samples) {
    const node = schema.nodeFromJSON(toDoc(parseMarkdown(body)));
    expect(() => node.check(), slug).not.toThrow();
    expect(writeMarkdown(fromDoc(node.toJSON() as Node)), slug).toBe(
      writeMarkdown(parseMarkdown(body))
    );
  }
});
