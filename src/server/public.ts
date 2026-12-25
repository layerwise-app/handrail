import { and, eq, inArray } from 'drizzle-orm';
import { db } from '~/db';
import { article, change, redirect, section, version } from '~/db/schema';
import { config } from '~/handrail.config';
import { walk } from '~/markdown/ids';
import { parseMarkdown } from '~/markdown/parse';
import type { Block } from '~/markdown/types';
import { drawings, type Drawing } from '~/content/drawings';
import { homeDrawing } from '~/content/home';
import { media } from '~/db/schema';
import {
  articlePath,
  ensureReady,
  getEngine,
  getMeta,
  publishedChanges,
  publishedRows,
  readOrRecover
} from './store';

/*
 * Everything a reader can see. Each query starts from the published version,
 * never from the draft columns of `article`.
 */

export type ContentsSection = {
  id: string;
  kind: 'help' | 'developer';
  title: string;
  summary: string;
  articles: { slug: string; title: string; path: string }[];
};

export const getContents = () =>
  readOrRecover(readContents, (sections) => !sections.length);

async function readContents(): Promise<ContentsSection[]> {
  const [sections, rows] = await Promise.all([
    db.select().from(section).orderBy(section.position),
    db
      .select({
        slug: version.slug,
        title: version.title,
        sectionId: article.sectionId
      })
      .from(article)
      .innerJoin(version, eq(article.publishedVersionId, version.id))
      .orderBy(article.position)
  ]);
  return sections
    .filter((item) => item.kind === 'help' || config.parts.developers)
    .map((item) => ({
      id: item.id,
      kind: item.kind,
      title: item.title,
      summary: item.summary,
      articles: rows
        .filter((row) => row.sectionId === item.id)
        .map((row) => ({
          slug: row.slug,
          title: row.title,
          path: articlePath(item.kind, row.slug)
        }))
    }))
    .filter((item) => item.articles.length > 0);
}

export async function getShell() {
  const contents = await getContents();
  const indexVersion = await readOrRecover(
    () => getMeta('index_version'),
    (value) => !value
  );
  return { contents, indexVersion: indexVersion ?? '' };
}

/** The newest changes, and the drawing on the home page. */
export async function getHome() {
  const drawing = drawings[homeDrawing.drawing];
  return {
    changes: await getChanges(4),
    assets: {
      drawings: drawing ? { [homeDrawing.drawing]: drawing } : {},
      media: {}
    } as Assets
  };
}

export type ArticlePage = {
  id: string;
  slug: string;
  path: string;
  kind: 'help' | 'developer';
  title: string;
  summary: string;
  blocks: Block[];
  assets: Assets;
  section: { id: string; title: string };
  changedAt: number;
  related: { title: string; path: string; summary: string }[];
};

export type MediaInfo = {
  width: number;
  height: number;
  sizes: number[];
  type: string;
};

/** The pictures these blocks use: drawing markup, and the size of each upload. */
export type Assets = {
  drawings: Record<string, Drawing>;
  media: Record<string, MediaInfo>;
};

export async function assetsFor(blocks: Block[]): Promise<Assets> {
  const out: Assets = { drawings: {}, media: {} };
  const ids: string[] = [];
  walk(blocks, (block) => {
    if (block.type !== 'figure') return;
    const [scheme, name = ''] = block.src.split(':');
    const drawing = scheme === 'drawing' ? drawings[name] : undefined;
    if (drawing) out.drawings[name] = drawing;
    if (scheme === 'media') ids.push(name);
  });
  if (ids.length) {
    const rows = await db.select().from(media).where(inArray(media.id, ids.slice(0, 90)));
    for (const { id, width, height, sizes, type } of rows)
      out.media[id] = { width, height, sizes, type };
  }
  return out;
}

export type ArticleResult =
  | { type: 'found'; article: ArticlePage }
  | { type: 'moved'; path: string }
  | { type: 'missing' };

export const getArticle = (
  slug: string,
  kind: 'help' | 'developer'
): Promise<ArticleResult> =>
  readOrRecover(
    () => readArticle(slug, kind),
    (result) => result.type === 'missing'
  );

async function readArticle(
  slug: string,
  kind: 'help' | 'developer'
): Promise<ArticleResult> {
  if (kind === 'developer' && !config.parts.developers)
    return { type: 'missing' };
  const [row] = await db
    .select({
      id: article.id,
      slug: version.slug,
      title: version.title,
      summary: version.summary,
      body: version.body,
      changedAt: version.changedAt,
      createdAt: version.createdAt,
      sectionId: section.id,
      sectionTitle: section.title,
      kind: section.kind
    })
    .from(version)
    .innerJoin(article, eq(article.publishedVersionId, version.id))
    .innerJoin(section, eq(article.sectionId, section.id))
    .where(eq(version.slug, slug));
  if (!row) return findRedirect(slug);
  if (row.kind !== kind)
    return row.kind === 'developer' && !config.parts.developers
      ? { type: 'missing' }
      : { type: 'moved', path: articlePath(row.kind, row.slug) };
  const blocks = parseMarkdown(row.body);
  const saved = await readOrRecover(
    () => getMeta('related'),
    (value) => !value
  );
  const slugs = (JSON.parse(saved ?? '{}') as Record<string, string[]>)[row.slug];
  const engine = slugs?.length ? await getEngine() : null;
  const related = (slugs ?? []).flatMap((other) => {
    const found = engine?.index.articles.find(
      (item) => item.p === articlePath(row.kind, other)
    );
    return found ? [{ title: found.t, path: found.p, summary: found.d }] : [];
  });
  return {
    type: 'found',
    article: {
      id: row.id,
      slug: row.slug,
      path: articlePath(row.kind, row.slug),
      kind: row.kind,
      title: row.title,
      summary: row.summary,
      blocks,
      assets: await assetsFor(blocks),
      section: { id: row.sectionId, title: row.sectionTitle },
      changedAt: (row.changedAt ?? row.createdAt).getTime(),
      related
    }
  };
}

/** 1 hop, always to where the article lives now, and only while it's published. */
async function findRedirect(slug: string): Promise<ArticleResult> {
  const [row] = await db
    .select({ slug: version.slug, kind: section.kind })
    .from(redirect)
    .innerJoin(article, eq(redirect.articleId, article.id))
    .innerJoin(version, eq(article.publishedVersionId, version.id))
    .innerJoin(section, eq(article.sectionId, section.id))
    .where(eq(redirect.slug, slug));
  if (!row || row.slug === slug) return { type: 'missing' };
  if (row.kind === 'developer' && !config.parts.developers)
    return { type: 'missing' };
  return { type: 'moved', path: articlePath(row.kind, row.slug) };
}

/** A draft, for someone holding its preview link. */
export async function getPreview(token: string) {
  await ensureReady();
  if (!/^[0-9a-f]{32}$/.test(token)) return null;
  const [row] = await db
    .select({
      title: article.title,
      summary: article.summary,
      body: article.body,
      updatedAt: article.updatedAt,
      kind: section.kind,
      sectionTitle: section.title
    })
    .from(article)
    .innerJoin(section, eq(article.sectionId, section.id))
    .where(eq(article.previewToken, token));
  if (!row) return null;
  const blocks = parseMarkdown(row.body);
  return {
    title: row.title,
    summary: row.summary,
    kind: row.kind,
    sectionTitle: row.sectionTitle,
    updatedAt: row.updatedAt.getTime(),
    blocks,
    assets: await assetsFor(blocks)
  };
}

export type ChangeItem = {
  slug: string;
  date: string;
  type: 'Added' | 'Changed' | 'Fixed';
  area: string;
  title: string;
  summary: string;
};

export async function getChanges(limit?: number): Promise<ChangeItem[]> {
  if (!config.parts.changelog) return [];
  const rows = await readOrRecover(publishedChanges, (found) => !found.length);
  return rows
    .slice(0, limit)
    .map(({ slug, date, type, area, title, summary }) => ({
      slug,
      date,
      type,
      area,
      title,
      summary
    }));
}

export async function getChange(slug: string) {
  if (!config.parts.changelog) return null;
  const [row] = await readOrRecover(
    () =>
      db
        .select()
        .from(change)
        .where(and(eq(change.slug, slug), eq(change.status, 'published'))),
    (rows) => !rows.length
  );
  if (!row) return null;
  const blocks = parseMarkdown(row.body);
  const all = await getChanges();
  const at = all.findIndex((item) => item.slug === slug);
  return {
    slug: row.slug,
    date: row.date,
    type: row.type,
    area: row.area,
    title: row.title,
    summary: row.summary,
    blocks,
    assets: await assetsFor(blocks),
    newer: all[at - 1] ?? null,
    older: all[at + 1] ?? null
  };
}

export async function getSearchResults(query: string) {
  const engine = await getEngine();
  const { hits, terms } = engine.search(`${query} `, 20);
  return { hits, terms: [...terms] };
}

export { publishedRows };
