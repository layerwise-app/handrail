import { drawings } from '~/content/drawings';
import { checks } from '~/content/checks';
import { photos } from '~/content/photos';
import { plain } from '~/markdown/inline';
import { walk } from '~/markdown/ids';
import { parseMarkdown } from '~/markdown/parse';
import type { Inline } from '~/markdown/types';
import type { Problem } from './types';

export type LinkFacts = {
  links: { path: string; title: string; isPublished: boolean }[];
  movedSlugs: string[];
  changeSlugs: string[];
};

const fixedPages = new Set(['/', '/search', '/contact', '/changelog', '/changelog/feed.xml', '/llms.txt']);

/** What to look at before publishing: broken links, missing alt text, links to drafts. */
export function findProblems(
  draft: { slug: string; summary: string; body: string },
  facts: LinkFacts
): Problem[] {
  const problems: Problem[] = [];
  const blocks = parseMarkdown(draft.body);
  if (!draft.summary.trim())
    problems.push({
      kind: 'empty',
      message: 'No summary',
      detail: 'Search engines and the contents list show it under the title.'
    });
  if (!blocks.length)
    problems.push({ kind: 'empty', message: 'No text', detail: 'The article is empty.' });

  const anchors = new Set<string>();
  walk(blocks, (block) => {
    anchors.add(block.id);
    if (block.type === 'steps') for (const step of block.items) anchors.add(step.id);
  });

  const links: { href: string; label: string }[] = [];
  const inline = (nodes: Inline[]) => {
    for (const node of nodes) {
      if (node.t === 'link') links.push({ href: node.href, label: plain(node.c) });
      if ('c' in node) inline(node.c);
    }
  };
  walk(blocks, (block) => {
    if (block.type === 'heading' || block.type === 'para') inline(block.c);
    if (block.type === 'table') {
      block.head.forEach(inline);
      for (const row of block.rows) row.cells.forEach(inline);
    }
    if (block.type === 'figure') {
      if (!block.alt.trim())
        problems.push({
          kind: 'alt',
          message: 'A picture has no alt text',
          detail: 'Say what it shows, for people who can’t see it.'
        });
      const [scheme, name = ''] = block.src.split(':');
      if (
        (scheme === 'drawing' && !drawings[name]) ||
        (scheme === 'photo' && !photos[name])
      )
        problems.push({
          kind: 'broken',
          message: `The picture ${name} doesn’t exist`,
          detail: 'Choose another picture.'
        });
    }
    if (block.type === 'check' && !checks[block.name])
      problems.push({
        kind: 'broken',
        message: `The check ${block.name} doesn’t exist`,
        detail: 'Checks are listed in src/content/checks.ts.'
      });
  });

  for (const { href, label } of links) {
    if (href.startsWith('#')) {
      if (!anchors.has(href.slice(1)))
        problems.push({
          kind: 'broken',
          message: `“${label}” goes nowhere`,
          detail: `This article has no line called ${href}.`
        });
      continue;
    }
    if (!href.startsWith('/')) continue;
    const path = href.split(/[?#]/)[0]!.replace(/(.)\/$/, '$1').replace(/\.md$/, '');
    if (fixedPages.has(path)) continue;
    if (/^\/(photos|media)\//.test(path)) continue;
    const target = facts.links.find((link) => link.path === path);
    if (target?.isPublished) continue;
    if (path === `/help/${draft.slug}` || path === `/developers/${draft.slug}`) continue;
    if (target)
      problems.push({
        kind: 'unpublished',
        message: `“${label}” links to a draft`,
        detail: `Readers can’t open “${target.title}” until it’s published.`
      });
    else if (
      !facts.movedSlugs.includes(path.split('/').at(-1)!) &&
      !(path.startsWith('/changelog/') && facts.changeSlugs.includes(path.slice(11)))
    )
      problems.push({
        kind: 'broken',
        message: `“${label}” is a broken link`,
        detail: `Nothing is at ${path}.`
      });
  }
  return problems;
}
