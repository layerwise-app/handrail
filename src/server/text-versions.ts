import { checks, describeWhen } from '~/content/checks';
import { lightPatterns, patternLabel } from '~/content/lights';
import { config } from '~/handrail.config';
import { siteUrl } from '~/lib/site';
import { parseInline, writeInline } from '~/markdown/inline';
import type { Block, Inline } from '~/markdown/types';
import { writeMarkdown } from '~/markdown/write';
import type { ArticlePage, ContentsSection } from './public';

const text = (v: string): Inline[] => [{ t: 'text', v }];
const para = (c: Inline[]): Block => ({ type: 'para', id: '', c });

/**
 * Rewrites the site's own blocks as ordinary Markdown, so the .md version
 * reads well anywhere: in a terminal, a note, or another tool.
 */
function simplify(blocks: Block[]): Block[] {
  return blocks.flatMap((block): Block[] => {
    switch (block.type) {
      case 'figure':
        return [
          para([
            {
              t: 'em',
              c: text(
                `${block.src.startsWith('photo:') ? 'Photo' : 'Drawing'}: ${block.alt}.`
              )
            }
          ]),
          ...(block.callouts.length
            ? [
                {
                  type: 'list',
                  id: '',
                  ordered: false,
                  items: block.callouts.map((callout) => [
                    para(text(`${callout.n}: ${callout.label}`))
                  ])
                } satisfies Block
              ]
            : [])
        ];
      case 'steps':
        return [
          ...(block.figure ? simplify([block.figure]) : []),
          {
            type: 'list',
            id: '',
            ordered: true,
            items: block.items.map((step) => simplify(step.blocks))
          }
        ];
      case 'note': {
        const label =
          block.title ??
          (block.kind === 'warning' ? 'Warning' : block.kind === 'note' ? 'Note' : '');
        return [
          ...(label ? [para([{ t: 'strong', c: text(label) }])] : []),
          ...simplify(block.blocks)
        ];
      }
      case 'details':
        return [
          para([{ t: 'strong', c: text(block.title) }]),
          ...simplify(block.blocks)
        ];
      case 'tabs':
        return block.items.flatMap((item) => [
          para([{ t: 'strong', c: text(item.label) }]),
          ...simplify(item.blocks)
        ]);
      case 'samples':
        return block.items.map((item) => ({
          type: 'code' as const,
          id: '',
          lang: item.lang === 'curl' ? 'bash' : item.lang,
          v: item.v
        }));
      case 'endpoint':
        return [para([{ t: 'code', v: `${block.method} ${block.path}` }])];
      case 'lights':
        return [
          {
            type: 'table',
            id: '',
            head: ['Light', 'What it means', 'What to do'].map(text),
            rows: lightPatterns.map((pattern) => ({
              id: '',
              cells: [
                text(patternLabel(pattern)),
                text(pattern.meaning),
                parseInline(
                  `${pattern.action} [${pattern.linkLabel}](/help/${pattern.article})`
                )
              ]
            }))
          }
        ];
      case 'check': {
        const check = checks[block.name];
        if (!check) return [];
        return [
          para([{ t: 'strong', c: text(check.title) }]),
          {
            type: 'list',
            id: '',
            ordered: false,
            items: check.outcomes.map((outcome) => [
              para(
                text(
                  `${describeWhen(check, outcome)} → ${outcome.title}. ${outcome.text}`
                )
              )
            ])
          }
        ];
      }
      case 'list':
        return [{ ...block, items: block.items.map(simplify) }];
      default:
        return [block];
    }
  });
}

/** Turns links on this site into full addresses. */
const absolute = (markdown: string) =>
  markdown.replace(/\]\((\/[^)]*)\)/g, (_, path: string) => `](${siteUrl(path)})`);

/** Ids aren't part of ordinary Markdown. */
const withoutIds = (markdown: string) =>
  markdown.replace(/ \{#[\w-]+\}$/gm, '');

export function articleMarkdown(article: ArticlePage): string {
  const date = new Date(article.changedAt).toISOString().slice(0, 10);
  return `# ${writeInline(text(article.title))}

${writeInline(text(article.summary))}

Source: ${siteUrl(article.path)}
Last changed: ${date}

${absolute(withoutIds(writeMarkdown(simplify(article.blocks))))}`;
}

export function llmsText(contents: ContentsSection[]): string {
  return `# ${config.siteName}

> ${config.description}

Every page below is plain Markdown.

${contents
  .map(
    (section) =>
      `## ${section.title}\n\n${section.articles.map((article) => `- [${article.title}](${siteUrl(`${article.path}.md`)})`).join('\n')}`
  )
  .join('\n\n')}
`;
}

export const escapeXml = (value: string) =>
  value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&apos;');

export function rss(
  changes: { slug: string; date: string; type: string; title: string; summary: string }[]
): string {
  const items = changes
    .map(
      (change) => `  <item>
    <title>${escapeXml(change.title)}</title>
    <link>${escapeXml(siteUrl(`/changelog/${change.slug}`))}</link>
    <guid isPermaLink="true">${escapeXml(siteUrl(`/changelog/${change.slug}`))}</guid>
    <category>${escapeXml(change.type)}</category>
    <pubDate>${new Date(`${change.date}T12:00:00Z`).toUTCString()}</pubDate>
    <description>${escapeXml(change.summary)}</description>
  </item>`
    )
    .join('\n');
  return `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">
<channel>
  <title>${escapeXml(`${config.product} changelog`)}</title>
  <link>${escapeXml(siteUrl('/changelog'))}</link>
  <atom:link href="${escapeXml(siteUrl('/changelog/feed.xml'))}" rel="self" type="application/rss+xml"/>
  <description>${escapeXml(`What’s new in ${config.product}: the app, the software, and the product.`)}</description>
  <language>en-us</language>
${items}
</channel>
</rss>
`;
}

export const sitemap = (pages: { path: string; date?: string }[]) =>
  `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${pages
  .map(
    (page) =>
      `  <url><loc>${escapeXml(siteUrl(page.path))}</loc>${page.date ? `<lastmod>${page.date}</lastmod>` : ''}</url>`
  )
  .join('\n')}
</urlset>
`;
