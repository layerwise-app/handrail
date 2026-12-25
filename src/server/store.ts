import { and, asc, eq, inArray, sql } from 'drizzle-orm';
import { db } from '~/db';
import {
  article,
  change,
  meta,
  section,
  synonym,
  version
} from '~/db/schema';
import { sampleSections, sampleSynonyms } from '~/content/sections';
import { parseMarkdown } from '~/markdown/parse';
import { buildRecords, type SearchRecord } from '~/search/records';
import { createEngine, type Engine, type SearchIndex } from '~/search/engine';
import { stem, words, isStopword } from '~/search/text';
import { config } from '~/handrail.config';
import { sampleArticles, sampleChanges } from './sample';

export const articlePath = (kind: 'help' | 'developer', slug: string) =>
  `/${kind === 'developer' ? 'developers' : 'help'}/${slug}`;

export async function getMeta(key: string): Promise<string | null> {
  const [row] = await db
    .select({ value: meta.value })
    .from(meta)
    .where(eq(meta.key, key));
  return row?.value ?? null;
}

export const setMeta = (key: string, value: string) =>
  db
    .insert(meta)
    .values({ key, value })
    .onConflictDoUpdate({ target: meta.key, set: { value } });

let ready: Promise<unknown> | null = null;
let checking: Promise<void> | null = null;

/**
 * Adds the sample content the first time anyone opens the site, and never
 * again. After 1 look at the database it's free, so every read can start here.
 */
export function ensureReady(): Promise<unknown> {
  ready ??= recover().catch((error: unknown) => {
    ready = null;
    throw error;
  });
  return ready;
}

/**
 * Looks at the database itself, and repairs what's missing: the content of an
 * empty one, or a search index that was never saved.
 */
export function recover(): Promise<void> {
  checking ??= check().finally(() => {
    checking = null;
  });
  return checking;
}

async function check(): Promise<void> {
  const rows = await db
    .select({ key: meta.key })
    .from(meta)
    .where(inArray(meta.key, ['seeded', 'index_version']));
  const has = new Set(rows.map((row) => row.key));
  if (!has.has('seeded')) await seedOnce();
  else if (has.has('index_version')) return;
  // Pages work without the index, so failing here doesn't take them down. The
  // next reader finds it missing and tries again.
  try {
    await rebuildIndex();
  } catch (error) {
    console.error('[search] The index could not be saved:', error);
  }
}

/**
 * Reads something every site has. A full site pays nothing extra; only an empty
 * answer makes it ask the database whether it was cleared, and read again.
 */
export async function readOrRecover<T>(
  read: () => Promise<T>,
  isMissing: (value: T) => boolean
): Promise<T> {
  await ensureReady();
  const value = await read();
  if (!isMissing(value)) return value;
  await recover();
  // Again even when there was nothing left to repair: another request may have
  // done it since the first read.
  return read();
}

async function seedOnce(): Promise<void> {
  const noon = (day: string) => new Date(`${day}T17:00:00Z`);
  const articles = sampleArticles().map((item) => ({
    ...item,
    id: crypto.randomUUID(),
    versionId: crypto.randomUUID()
  }));
  const at = Date.now();
  // Each table is 1 statement that unpacks JSON, to stay far below D1's limits.
  // The first statement fails if another request got here first, and undoes the rest.
  const statements = [
    db.insert(meta).values({ key: 'seeded', value: new Date().toISOString() }),
    db.insert(meta).values({
      key: 'visitor_secret',
      value: crypto.randomUUID() + crypto.randomUUID()
    }),
    db.run(sql`insert into section (id, kind, title, summary, position)
      select value->>'id', value->>'kind', value->>'title', value->>'summary', key
      from json_each(${JSON.stringify(sampleSections)})`),
    db.run(sql`insert into article (id, section_id, position, slug, title, summary, body, revision, updated_at, created_at, is_dirty, published_version_id)
      select value->>'id', value->>'section', value->>'order', value->>'slug', value->>'title', value->>'summary', value->>'body', 1, value->>'at', value->>'at', 0, value->>'versionId'
      from json_each(${JSON.stringify(
        articles.map(({ isPublished, versionId, changed, ...item }) => ({
          ...item,
          at: noon(changed).getTime(),
          versionId: isPublished ? versionId : null
        }))
      )})`),
    db.run(sql`insert into version (id, article_id, number, kind, slug, title, summary, body, records, note, changed_at, created_at)
      select value->>'versionId', value->>'id', 1, 'published', value->>'slug', value->>'title', value->>'summary', value->>'body', value->'records', '', value->>'at', value->>'at'
      from json_each(${JSON.stringify(
        articles
          .filter((item) => item.isPublished)
          .map((item) => ({
            ...item,
            at: noon(item.changed).getTime(),
            records: buildRecords(parseMarkdown(item.body))
          }))
      )})`),
    db.run(sql`insert into change (id, slug, date, type, area, title, summary, body, status, revision, updated_at)
      select value->>'id', value->>'slug', value->>'date', value->>'type', value->>'area', value->>'title', value->>'summary', value->>'body', 'published', 1, ${at}
      from json_each(${JSON.stringify(sampleChanges().map((item) => ({ ...item, id: crypto.randomUUID() })))})`),
    db.run(sql`insert into synonym (id, terms, created_at)
      select value->>'id', value->'terms', ${at} + key
      from json_each(${JSON.stringify(sampleSynonyms.map((terms) => ({ id: crypto.randomUUID(), terms })))})`)
  ] as const;
  try {
    await db.batch(statements);
  } catch (error) {
    if (await getMeta('seeded')) return;
    throw error;
  }
}

/** Every published article with its section, in reading order. */
export const publishedRows = () =>
  db
    .select({
      id: article.id,
      slug: version.slug,
      title: version.title,
      summary: version.summary,
      body: version.body,
      records: version.records,
      changedAt: version.changedAt,
      sectionId: section.id,
      sectionTitle: section.title,
      kind: section.kind
    })
    .from(article)
    .innerJoin(version, eq(article.publishedVersionId, version.id))
    .innerJoin(section, eq(article.sectionId, section.id))
    .orderBy(asc(section.position), asc(article.position));

const isOn = (kind: 'help' | 'developer') =>
  kind === 'help' || config.parts.developers;

/** What readers' browsers search, and the rows it came from. */
async function buildIndex() {
  const [rows, groups] = await Promise.all([
    publishedRows(),
    db
      .select({ terms: synonym.terms })
      .from(synonym)
      .orderBy(asc(synonym.createdAt))
  ]);
  const shown = rows.filter((row) => isOn(row.kind));
  const body = {
    articles: shown.map((row) => ({
      p: articlePath(row.kind, row.slug),
      t: row.title,
      d: row.summary,
      s: row.sectionTitle
    })),
    records: shown.map(
      (row) => row.records ?? buildRecords(parseMarkdown(row.body))
    ),
    synonyms: groups.map((group) => group.terms)
  };
  const v = (await digest(JSON.stringify(body))).slice(0, 12);
  const index: SearchIndex = { v, ...body };
  return { index, shown };
}

/**
 * Rebuilds what readers' browsers search, and which articles are related. Runs
 * after anything is published, moved, or given a synonym.
 */
export async function rebuildIndex(): Promise<void> {
  const { index, shown } = await buildIndex();
  await db.batch([
    setMeta('index', JSON.stringify(index)),
    setMeta('index_version', index.v),
    setMeta('related', JSON.stringify(relate(shown)))
  ]);
  engineCache = null;
}

/** Articles that link to each other come first, then ones that share rare words. */
function relate(rows: Awaited<ReturnType<typeof publishedRows>>) {
  const terms = rows.map(
    (row) =>
      new Set(
        words(
          `${row.title} ${row.summary} ${(row.records ?? []).map((record: SearchRecord) => record.h ?? '').join(' ')}`
        )
          .filter((word) => !isStopword(word))
          .map(stem)
      )
  );
  const spread = new Map<string, number>();
  for (const set of terms)
    for (const term of set) spread.set(term, (spread.get(term) ?? 0) + 1);
  const links = rows.map((row) => {
    const paths = new Set(
      [...row.body.matchAll(/\]\(\/(?:help|developers)\/([\w-]+)/g)].map((m) => m[1]!)
    );
    return paths;
  });
  const out: Record<string, string[]> = {};
  rows.forEach((row, i) => {
    out[row.slug] = rows
      .map((other, j) => {
        if (i === j || other.kind !== row.kind) return { slug: other.slug, score: 0 };
        let score = 0;
        for (const term of terms[i]!)
          if (terms[j]!.has(term))
            score += Math.log(rows.length / spread.get(term)!);
        if (links[i]!.has(other.slug)) score += 3;
        if (links[j]!.has(row.slug)) score += 3;
        return { slug: other.slug, score };
      })
      .filter((other) => other.score > 3)
      .sort((a, b) => b.score - a.score)
      .slice(0, 4)
      .map((other) => other.slug);
  });
  return out;
}

export async function digest(text: string): Promise<string> {
  const bytes = await crypto.subtle.digest(
    'SHA-256',
    new TextEncoder().encode(text)
  );
  return [...new Uint8Array(bytes)]
    .map((byte) => byte.toString(16).padStart(2, '0'))
    .join('');
}

let engineCache: Engine | null = null;

/** The saved index. When it can't be saved, a new one from the articles. */
export async function getIndexJson(): Promise<string> {
  const saved = await readOrRecover(
    () => getMeta('index'),
    (value) => !value
  );
  return saved ?? JSON.stringify((await buildIndex()).index);
}

/** The search engine on the server, for the results page that works without JavaScript. */
export async function getEngine(): Promise<Engine> {
  const v = await readOrRecover(
    () => getMeta('index_version'),
    (value) => !value
  );
  if (!engineCache || engineCache.index.v !== v)
    engineCache = createEngine(JSON.parse(await getIndexJson()) as SearchIndex);
  return engineCache;
}

export const publishedChanges = () =>
  db
    .select()
    .from(change)
    .where(and(eq(change.status, 'published')))
    .orderBy(sql`${change.date} desc, ${change.title}`);
