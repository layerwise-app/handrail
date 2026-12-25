import { and, asc, desc, eq, gt, gte, inArray, isNull, ne, or, sql } from 'drizzle-orm';
import { db } from '~/db';
import {
  article,
  articleView,
  change,
  feedback,
  invite,
  media,
  presence,
  redirect,
  search,
  section,
  synonym,
  user,
  version,
  session
} from '~/db/schema';
import { drawings } from '~/content/drawings';
import { config, team } from '~/handrail.config';
import { siteUrl } from '~/lib/site';
import { readFrontmatter, writeFrontmatter } from '~/markdown/frontmatter';
import { slugify } from '~/markdown/ids';
import { parseMarkdown } from '~/markdown/parse';
import { writeMarkdown } from '~/markdown/write';
import { buildRecords } from '~/search/records';
import { emailsToday, sendMail } from '~/server/mail';
import { assetsFor } from '~/server/public';
import { articlePath, digest, getEngine, rebuildIndex, recover } from '~/server/store';
import { HOUR, withinLimit } from '~/server/visitor';
import { makeZip } from '~/server/zip';
import { findProblems } from './checks';
import { groupGaps } from './gaps';
import { InputError, isEmail, list, oneOf, text, whole } from './input';
import type {
  Actor,
  ArticleDraft,
  ChangeDraft,
  ChangeRow,
  EditorData,
  FeedbackItem,
  Gap,
  ImportPlan,
  InviteItem,
  Overview,
  Person,
  Problem,
  Role,
  SaveResult,
  SynonymGroup,
  TreeSection,
  VersionItem
} from './types';

/**
 * Every studio function, with the role it needs. The server checks the role in
 * 1 place before it runs any of them; see studio.functions.ts.
 */
type Op<I, O> = {
  role: Role;
  run: (input: I, actor: Actor) => Promise<O>;
};
const op = <I, O>(role: Role, run: Op<I, O>['run']): Op<I, O> => ({ role, run });

const DAY = 24 * HOUR;
const none = undefined as void;

function readDraft(input: unknown): ArticleDraft {
  const title = text(input, 'title', { max: 120, min: 1 });
  const slug = slugify(text(input, 'slug', { max: 80 }) || title);
  if (!slug) throw new InputError('Enter an address with letters or numbers.');
  return {
    title,
    slug,
    summary: text(input, 'summary', { max: 300 }),
    body: text(input, 'body', { max: 200_000 })
  };
}

/** Whether another article, live or draft, already has this address. */
async function slugTaken(slug: string, exceptId: string): Promise<boolean> {
  const rows = await db
    .select({ id: article.id })
    .from(article)
    .leftJoin(version, eq(article.publishedVersionId, version.id))
    .where(
      and(
        ne(article.id, exceptId),
        or(eq(article.slug, slug), eq(version.slug, slug))
      )
    )
    .limit(1);
  return rows.length > 0;
}

async function freeSlug(wanted: string, exceptId = ''): Promise<string> {
  const base = slugify(wanted) || 'untitled';
  let slug = base;
  for (let n = 2; await slugTaken(slug, exceptId); n++) slug = `${base}-${n}`;
  return slug;
}

async function findArticle(id: string) {
  const [row] = await db.select().from(article).where(eq(article.id, id));
  if (!row) throw new InputError('This article was deleted.');
  return row;
}

async function nameOf(id: string | null): Promise<string> {
  if (!id) return 'Sample';
  const [row] = await db
    .select({ name: user.name })
    .from(user)
    .where(eq(user.id, id));
  return row?.name ?? 'A former teammate';
}

async function nextNumber(articleId: string): Promise<number> {
  const [row] = await db
    .select({ top: sql<number>`coalesce(max(${version.number}), 0)` })
    .from(version)
    .where(eq(version.articleId, articleId));
  return (row?.top ?? 0) + 1;
}

async function keepVersion(
  articleId: string,
  draft: ArticleDraft,
  by: string | null,
  note: string
): Promise<string> {
  const [row] = await db
    .insert(version)
    .values({
      articleId,
      number: await nextNumber(articleId),
      kind: 'kept',
      ...draft,
      note,
      createdBy: by
    })
    .returning({ id: version.id });
  return row!.id;
}

async function saveArticle(input: unknown, actor: Actor): Promise<SaveResult> {
  const id = text(input, 'id', { min: 1 });
  const base = whole(input, 'revision');
  const draft = readDraft(input);
  const row = await findArticle(id);
  if (draft.slug !== row.slug && (await slugTaken(draft.slug, id))) {
    if (row.publishedVersionId)
      throw new InputError(`Another article already uses the address ${draft.slug}.`);
    // A new draft's address follows its title, so it steps aside by itself.
    draft.slug = await freeSlug(draft.slug, id);
  }

  const live = row.publishedVersionId
    ? (
        await db
          .select()
          .from(version)
          .where(eq(version.id, row.publishedVersionId))
      )[0]
    : undefined;
  const isDirty =
    !live ||
    live.title !== draft.title ||
    live.summary !== draft.summary ||
    live.slug !== draft.slug ||
    live.body !== draft.body;
  const updatedAt = new Date();
  // The revision in `where` is the lock: only 1 of 2 saves from the same base
  // can match it.
  const [saved] = await db
    .update(article)
    .set({
      ...draft,
      isDirty: Boolean(live) && isDirty,
      revision: base + 1,
      updatedAt,
      updatedBy: actor.id
    })
    .where(and(eq(article.id, id), eq(article.revision, base)))
    .returning({ revision: article.revision });
  if (saved)
    return {
      type: 'saved',
      revision: saved.revision,
      slug: draft.slug,
      updatedAt: updatedAt.getTime(),
      isDirty: Boolean(live) && isDirty
    };

  const theirs = await findArticle(id);
  const keptId = await keepVersion(
    id,
    draft,
    actor.id,
    `${actor.name}’s copy, kept when 2 people edited at once`
  );
  return {
    type: 'conflict',
    keptId,
    theirs: {
      title: theirs.title,
      summary: theirs.summary,
      slug: theirs.slug,
      body: theirs.body,
      revision: theirs.revision,
      updatedAt: theirs.updatedAt.getTime(),
      updatedBy: await nameOf(theirs.updatedBy)
    }
  };
}

/** Links an article may point at, published or not. */
async function linkTargets(): Promise<EditorData['links']> {
  const rows = await db
    .select({
      slug: article.slug,
      title: article.title,
      liveSlug: version.slug,
      kind: section.kind
    })
    .from(article)
    .innerJoin(section, eq(article.sectionId, section.id))
    .leftJoin(version, eq(article.publishedVersionId, version.id))
    .orderBy(asc(section.position), asc(article.position));
  return rows.map((row) => ({
    path: articlePath(row.kind, row.liveSlug ?? row.slug),
    title: row.title,
    isPublished: Boolean(row.liveSlug)
  }));
}

async function problemsFor(id: string): Promise<Problem[]> {
  const row = await findArticle(id);
  const [links, moved, changes] = await Promise.all([
    linkTargets(),
    db.select({ slug: redirect.slug }).from(redirect),
    db
      .select({ slug: change.slug })
      .from(change)
      .where(eq(change.status, 'published'))
  ]);
  return findProblems(row, {
    links,
    movedSlugs: moved.map((item) => item.slug),
    changeSlugs: changes.map((item) => item.slug)
  });
}

async function publishArticle(input: unknown, actor: Actor) {
  const id = text(input, 'id', { min: 1 });
  const base = whole(input, 'revision');
  const row = await findArticle(id);
  if (row.revision !== base)
    throw new InputError(
      'Someone else changed this article a moment ago. Reload it before you publish.'
    );
  const [live] = row.publishedVersionId
    ? await db.select().from(version).where(eq(version.id, row.publishedVersionId))
    : [];
  if (await slugTaken(row.slug, id))
    throw new InputError(`Another article already uses the address ${row.slug}.`);
  const now = new Date();
  const isSameText =
    live?.title === row.title &&
    live.summary === row.summary &&
    live.body === row.body;
  const versionId = crypto.randomUUID();
  const [published] = await db.batch([
    // Publishes only the words that were checked: a save in between wins.
    db
      .update(article)
      .set({ publishedVersionId: versionId, isDirty: false })
      .where(and(eq(article.id, id), eq(article.revision, base)))
      .returning({ id: article.id }),
    db.insert(version).values({
      id: versionId,
      articleId: id,
      number: await nextNumber(id),
      kind: 'published',
      slug: row.slug,
      title: row.title,
      summary: row.summary,
      body: row.body,
      records: buildRecords(parseMarkdown(row.body)),
      note: text(input, 'note', { max: 200 }),
      changedAt: isSameText ? (live.changedAt ?? live.createdAt) : now,
      createdAt: now,
      createdBy: actor.id
    }),
    // A live address is never also a redirect, so A to B to A can't loop.
    db.delete(redirect).where(eq(redirect.slug, row.slug))
  ]);
  if (!published.length) {
    await db.delete(version).where(eq(version.id, versionId));
    throw new InputError(
      'Someone else changed this article a moment ago. Reload it before you publish.'
    );
  }
  if (live && live.slug !== row.slug)
    await db
      .insert(redirect)
      .values({ slug: live.slug, articleId: id })
      .onConflictDoUpdate({ target: redirect.slug, set: { articleId: id } });
  await rebuildIndex();
  return { liveSlug: row.slug, publishedAt: now.getTime() };
}

/** Writes 0, 1, 2… to a list of rows in 1 statement. */
const renumber = (table: 'article' | 'section', ids: string[]) =>
  db.run(
    sql`update ${sql.raw(table)} set position = (select key from json_each(${JSON.stringify(ids)}) where value = ${sql.raw(table)}.id) where id in (select value from json_each(${JSON.stringify(ids)}))`
  );

function readChange(input: unknown): ChangeDraft {
  const title = text(input, 'title', { max: 120, min: 1 });
  const date = text(input, 'date', { max: 10 });
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || Number.isNaN(Date.parse(date)))
    throw new InputError('Enter a date.');
  return {
    title,
    date,
    slug: slugify(text(input, 'slug', { max: 80 }) || title) || 'change',
    summary: text(input, 'summary', { max: 300 }),
    type: oneOf(input, 'type', ['Added', 'Changed', 'Fixed']),
    area: text(input, 'area', { max: 40 }),
    body: text(input, 'body', { max: 100_000 })
  };
}

async function changeSlugFree(slug: string, id: string) {
  const rows = await db
    .select({ id: change.id })
    .from(change)
    .where(and(eq(change.slug, slug), ne(change.id, id)));
  if (rows.length)
    throw new InputError(`Another entry already uses the address ${slug}.`);
}

type ImportFile = { name: string; text: string };

function readFiles(input: unknown): ImportFile[] {
  return list(input, 'files', 300).map((file) => ({
    name: text(file, 'name', { max: 300 }),
    text: text(file, 'text', { max: 200_000 })
  }));
}

async function planImport(files: ImportFile[]) {
  const [sections, rows] = await Promise.all([
    db.select().from(section).orderBy(section.position),
    db.select().from(article)
  ]);
  const seen = new Set<string>();
  return files.map((file) => {
    const { data, body: rawBody } = readFrontmatter(file.text.replace(/\r\n/g, '\n'));
    const heading = /^#\s+(.+)\n*/.exec(rawBody);
    const title = (data.title ?? heading?.[1] ?? '').trim().slice(0, 120);
    const body = heading && !data.title ? rawBody.slice(heading[0].length) : rawBody;
    const slug = slugify(
      data.slug || file.name.split('/').at(-1)!.replace(/\.md$/, '').replace(/^\d+-/, '') || title
    );
    const existing = rows.find((row) => row.slug === slug);
    const home =
      sections.find((item) => item.id === data.section || item.title === data.section) ??
      sections.find((item) => item.id === existing?.sectionId) ??
      sections[0]!;
    const draft: ArticleDraft = {
      title,
      slug,
      summary: (data.summary ?? '').slice(0, 300),
      // Reading and writing it back gives every file the same tidy form.
      body: writeMarkdown(parseMarkdown(body))
    };
    let action: ImportPlan['action'] = existing ? 'change' : 'new';
    let message = existing ? 'Replaces the draft' : `Adds a draft to ${home.title}`;
    if (!title || !slug) {
      action = 'problem';
      message = 'No title. Add “title: …” at the top of the file.';
    } else if (seen.has(slug)) {
      action = 'problem';
      message = `2 files use the address ${slug}.`;
    } else if (
      existing &&
      existing.title === draft.title &&
      existing.summary === draft.summary &&
      writeMarkdown(parseMarkdown(existing.body)) === draft.body
    ) {
      action = 'same';
      message = 'No changes';
    }
    seen.add(slug);
    return {
      existing,
      draft,
      sectionId: home.id,
      order: Number(data.order) || null,
      plan: {
        file: file.name,
        title: title || file.name,
        slug,
        section: home.title,
        action,
        message,
        before: existing?.body ?? '',
        after: draft.body
      } satisfies ImportPlan
    };
  });
}

export async function exportFiles(): Promise<{ name: string; text: string }[]> {
  const [sections, rows, changes] = await Promise.all([
    db.select().from(section).orderBy(section.position),
    db.select().from(article).orderBy(article.position),
    db.select().from(change).orderBy(desc(change.date))
  ]);
  return [
    ...sections.flatMap((item, i) =>
      rows
        .filter((row) => row.sectionId === item.id)
        .map((row, j) => ({
          name: `articles/${String(i + 1).padStart(2, '0')}-${slugify(item.title)}/${String(j + 1).padStart(2, '0')}-${row.slug}.md`,
          text: writeFrontmatter(
            {
              title: row.title,
              slug: row.slug,
              section: item.id,
              order: j + 1,
              status: row.publishedVersionId ? 'published' : 'draft',
              changed: row.updatedAt.toISOString().slice(0, 10),
              summary: row.summary
            },
            row.body
          )
        }))
    ),
    ...changes.map((row) => ({
      name: `changelog/${row.date}-${row.slug}.md`,
      text: writeFrontmatter(
        {
          title: row.title,
          slug: row.slug,
          date: row.date,
          type: row.type,
          area: row.area,
          status: row.status,
          summary: row.summary
        },
        row.body
      )
    }))
  ];
}

async function listGaps(): Promise<Gap[]> {
  const since = new Date(Date.now() - 90 * DAY);
  const [rows, groups] = await Promise.all([
    db
      .select()
      .from(search)
      .where(
        and(
          eq(search.isHandled, false),
          gte(search.lastAt, since),
          or(eq(search.results, 0), eq(search.clicks, 0))
        )
      )
      .orderBy(desc(search.count))
      .limit(400),
    db.select({ terms: synonym.terms }).from(synonym)
  ]);
  // A search that finds something by now, after a new article or synonym, is fixed.
  const engine = await getEngine();
  const open = rows.filter(
    (row) => row.results > 0 || engine.search(`${row.query} `, 1).hits.length === 0
  );
  return groupGaps(
    open.map((row) => ({ ...row, lastAt: row.lastAt.getTime() })),
    groups.map((group) => group.terms)
  );
}

export const ops = {
  /* The frame of the studio. */
  overview: op<void, Overview>('writer', async (_, actor) => {
    const [gaps, [count]] = await Promise.all([
      listGaps(),
      db
        .select({ value: sql<number>`count(*)` })
        .from(feedback)
        .where(
          and(
            eq(feedback.status, 'new'),
            or(eq(feedback.kind, 'message'), ne(feedback.text, ''))
          )
        )
    ]);
    return {
      me: { name: actor.name, email: actor.email, role: actor.role },
      counts: { gaps: gaps.length, feedback: count?.value ?? 0 }
    };
  }),

  /* Articles. */
  tree: op<void, TreeSection[]>('writer', async () => {
    const since = new Date(Date.now() - 30 * DAY).toISOString().slice(0, 10);
    const [sections, rows, views, votes, people] = await Promise.all([
      db.select().from(section).orderBy(section.position),
      db.select().from(article).orderBy(article.position),
      db
        .select({
          id: articleView.articleId,
          count: sql<number>`sum(${articleView.count})`
        })
        .from(articleView)
        .where(gte(articleView.day, since))
        .groupBy(articleView.articleId),
      db
        .select({
          id: feedback.articleId,
          yes: sql<number>`sum(${feedback.isHelpful} = 1)`,
          no: sql<number>`sum(${feedback.isHelpful} = 0)`
        })
        .from(feedback)
        .where(eq(feedback.kind, 'answer'))
        .groupBy(feedback.articleId),
      db.select({ id: user.id, name: user.name }).from(user)
    ]);
    const nameFor = (id: string | null) =>
      people.find((person) => person.id === id)?.name ?? '';
    return sections.map((item) => ({
      id: item.id,
      kind: item.kind,
      title: item.title,
      summary: item.summary,
      articles: rows
        .filter((row) => row.sectionId === item.id)
        .map((row) => {
          const vote = votes.find((entry) => entry.id === row.id);
          return {
            id: row.id,
            title: row.title,
            slug: row.slug,
            status: !row.publishedVersionId
              ? 'draft'
              : row.isDirty
                ? 'changed'
                : 'published',
            updatedAt: row.updatedAt.getTime(),
            updatedBy: nameFor(row.updatedBy),
            views: views.find((entry) => entry.id === row.id)?.count ?? 0,
            yes: vote?.yes ?? 0,
            no: vote?.no ?? 0,
            owner: nameFor(row.ownerId)
          };
        })
    }));
  }),
  moveArticle: op<{ id: string; sectionId: string; index: number }, void>(
    'writer',
    async (input) => {
      const id = text(input, 'id', { min: 1 });
      const sectionId = text(input, 'sectionId', { min: 1 });
      const index = whole(input, 'index');
      await findArticle(id);
      const [home] = await db.select().from(section).where(eq(section.id, sectionId));
      if (!home) throw new InputError('This section was deleted.');
      const others = await db
        .select({ id: article.id })
        .from(article)
        .where(and(eq(article.sectionId, sectionId), ne(article.id, id)))
        .orderBy(article.position);
      const order = others.map((row) => row.id);
      order.splice(Math.min(index, order.length), 0, id);
      await db.batch([
        db.update(article).set({ sectionId }).where(eq(article.id, id)),
        renumber('article', order)
      ]);
      await rebuildIndex();
    }
  ),
  createArticle: op<{ sectionId: string; title: string; body?: string }, { id: string }>(
    'writer',
    async (input, actor) => {
      const title = text(input, 'title', { max: 120 }) || 'Untitled article';
      const sectionId = text(input, 'sectionId');
      const sections = await db.select().from(section).orderBy(section.position);
      const home = sections.find((item) => item.id === sectionId) ?? sections[0];
      if (!home) throw new InputError('Add a section first.');
      const [last] = await db
        .select({ top: sql<number>`coalesce(max(${article.position}), 0)` })
        .from(article)
        .where(eq(article.sectionId, home.id));
      const [row] = await db
        .insert(article)
        .values({
          sectionId: home.id,
          position: (last?.top ?? 0) + 1,
          title,
          slug: await freeSlug(title),
          body: text(input, 'body', { max: 200_000 }),
          ownerId: actor.id,
          updatedBy: actor.id
        })
        .returning({ id: article.id });
      return { id: row!.id };
    }
  ),
  getArticle: op<{ id: string }, EditorData>('writer', async (input) => {
    const row = await findArticle(text(input, 'id', { min: 1 }));
    const [[home], [live], people, links, updatedBy] = await Promise.all([
      db.select().from(section).where(eq(section.id, row.sectionId)),
      db
        .select({ slug: version.slug })
        .from(version)
        .where(eq(version.id, row.publishedVersionId ?? '')),
      db
        .select({ id: user.id, name: user.name })
        .from(user)
        .where(inArray(user.role, ['owner', 'writer'])),
      linkTargets(),
      nameOf(row.updatedBy)
    ]);
    return {
      article: {
        id: row.id,
        title: row.title,
        summary: row.summary,
        slug: row.slug,
        body: row.body,
        revision: row.revision,
        updatedAt: row.updatedAt.getTime(),
        updatedBy,
        sectionId: row.sectionId,
        kind: home!.kind,
        sectionTitle: home!.title,
        ownerId: row.ownerId ?? '',
        isDirty: row.isDirty,
        liveSlug: live?.slug ?? null,
        previewToken: row.previewToken
      },
      assets: { ...(await assetsFor(parseMarkdown(row.body))), drawings },
      people,
      links
    };
  }),
  saveArticle: op<
    ArticleDraft & { id: string; revision: number },
    SaveResult
  >('writer', saveArticle),
  /** Puts your copy in place of theirs. Theirs is kept as a version first. */
  replaceArticle: op<ArticleDraft & { id: string; revision: number }, SaveResult>(
    'writer',
    async (input, actor) => {
      const row = await findArticle(text(input, 'id', { min: 1 }));
      if (row.revision === whole(input, 'revision'))
        await keepVersion(
          row.id,
          { title: row.title, summary: row.summary, slug: row.slug, body: row.body },
          row.updatedBy,
          `${await nameOf(row.updatedBy)}’s copy, kept when ${actor.name} replaced it`
        );
      return saveArticle(input, actor);
    }
  ),
  checkArticle: op<{ id: string }, Problem[]>('writer', (input) =>
    problemsFor(text(input, 'id', { min: 1 }))
  ),
  publishArticle: op<
    { id: string; revision: number; note?: string },
    { liveSlug: string; publishedAt: number }
  >('writer', publishArticle),
  unpublishArticle: op<{ id: string }, void>('writer', async (input) => {
    const id = text(input, 'id', { min: 1 });
    await findArticle(id);
    await db
      .update(article)
      .set({ publishedVersionId: null, isDirty: false })
      .where(eq(article.id, id));
    await rebuildIndex();
  }),
  deleteArticle: op<{ id: string }, void>('writer', async (input, actor) => {
    const row = await findArticle(text(input, 'id', { min: 1 }));
    if (row.publishedVersionId)
      throw new InputError('Take the article off the site before you delete it.');
    if (actor.role !== 'owner' && row.ownerId !== actor.id)
      throw new InputError('Only an owner, or the person who owns this article, can delete it.');
    await db.delete(article).where(eq(article.id, row.id));
  }),
  setArticleOwner: op<{ id: string; userId: string }, void>(
    'writer',
    async (input) => {
      const id = text(input, 'id', { min: 1 });
      const userId = text(input, 'userId');
      if (userId) {
        const [person] = await db
          .select({ id: user.id })
          .from(user)
          .where(and(eq(user.id, userId), inArray(user.role, ['owner', 'writer'])));
        if (!person) throw new InputError('This person isn’t on the team.');
      }
      await db
        .update(article)
        .set({ ownerId: userId || null })
        .where(eq(article.id, id));
    }
  ),
  shareArticle: op<{ id: string }, { token: string }>('writer', async (input) => {
    const id = text(input, 'id', { min: 1 });
    await findArticle(id);
    const token = [...crypto.getRandomValues(new Uint8Array(16))]
      .map((byte) => byte.toString(16).padStart(2, '0'))
      .join('');
    await db.update(article).set({ previewToken: token }).where(eq(article.id, id));
    return { token };
  }),
  unshareArticle: op<{ id: string }, void>('writer', async (input) => {
    await db
      .update(article)
      .set({ previewToken: null })
      .where(eq(article.id, text(input, 'id', { min: 1 })));
  }),
  /** Says "I'm here" and returns who else is, and how fresh their copy is. */
  beHere: op<{ id: string }, { others: string[]; revision: number; updatedBy: string }>(
    'writer',
    async (input, actor) => {
      const id = text(input, 'id', { min: 1 });
      const row = await findArticle(id);
      const seenAt = new Date();
      await db
        .insert(presence)
        .values({ articleId: id, userId: actor.id, seenAt })
        .onConflictDoUpdate({
          target: [presence.articleId, presence.userId],
          set: { seenAt }
        });
      const others = await db
        .select({ name: user.name })
        .from(presence)
        .innerJoin(user, eq(presence.userId, user.id))
        .where(
          and(
            eq(presence.articleId, id),
            ne(presence.userId, actor.id),
            gt(presence.seenAt, new Date(Date.now() - 25_000))
          )
        );
      return {
        others: others.map((other) => other.name),
        revision: row.revision,
        updatedBy: await nameOf(row.updatedBy)
      };
    }
  ),
  leaveArticle: op<{ id: string }, void>('writer', async (input, actor) => {
    await db
      .delete(presence)
      .where(
        and(
          eq(presence.articleId, text(input, 'id', { min: 1 })),
          eq(presence.userId, actor.id)
        )
      );
  }),

  /* Versions. */
  listVersions: op<{ id: string }, VersionItem[]>('writer', async (input) => {
    const row = await findArticle(text(input, 'id', { min: 1 }));
    const rows = await db
      .select({
        id: version.id,
        number: version.number,
        kind: version.kind,
        title: version.title,
        note: version.note,
        createdAt: version.createdAt,
        createdBy: user.name
      })
      .from(version)
      .leftJoin(user, eq(version.createdBy, user.id))
      .where(eq(version.articleId, row.id))
      .orderBy(desc(version.number));
    return rows.map((item) => ({
      ...item,
      createdAt: item.createdAt.getTime(),
      createdBy: item.createdBy ?? 'Sample',
      isLive: item.id === row.publishedVersionId
    }));
  }),
  getVersion: op<{ id: string }, ArticleDraft>('writer', async (input) => {
    const [row] = await db
      .select({
        title: version.title,
        summary: version.summary,
        slug: version.slug,
        body: version.body
      })
      .from(version)
      .where(eq(version.id, text(input, 'id', { min: 1 })));
    if (!row) throw new InputError('This version was deleted.');
    return row;
  }),
  /** Copies an old version into the draft. Readers see it after Publish. */
  restoreVersion: op<{ id: string; revision: number }, SaveResult>(
    'writer',
    async (input, actor) => {
      const [row] = await db
        .select()
        .from(version)
        .where(eq(version.id, text(input, 'id', { min: 1 })));
      if (!row) throw new InputError('This version was deleted.');
      const current = await findArticle(row.articleId);
      const base = whole(input, 'revision');
      if (
        (current.isDirty || !current.publishedVersionId) &&
        current.revision === base
      )
        await keepVersion(
          current.id,
          {
            title: current.title,
            summary: current.summary,
            slug: current.slug,
            body: current.body
          },
          current.updatedBy,
          `Draft from before version ${row.number} was restored`
        );
      return saveArticle(
        {
          id: row.articleId,
          revision: base,
          title: row.title,
          summary: row.summary,
          slug: current.slug,
          body: row.body
        },
        actor
      );
    }
  ),

  /* Sections. */
  saveSection: op<
    { id?: string; title: string; summary: string; kind?: 'help' | 'developer' },
    { id: string }
  >('writer', async (input) => {
    const id = text(input, 'id');
    const values = {
      title: text(input, 'title', { max: 60, min: 1 }),
      summary: text(input, 'summary', { max: 200 })
    };
    if (id) {
      await db.update(section).set(values).where(eq(section.id, id));
      await rebuildIndex();
      return { id };
    }
    const [last] = await db
      .select({ top: sql<number>`coalesce(max(${section.position}), 0)` })
      .from(section);
    const [row] = await db
      .insert(section)
      .values({
        ...values,
        kind: input.kind === 'developer' ? 'developer' : 'help',
        position: (last?.top ?? 0) + 1
      })
      .returning({ id: section.id });
    return { id: row!.id };
  }),
  moveSection: op<{ id: string; index: number }, void>('writer', async (input) => {
    const id = text(input, 'id', { min: 1 });
    const rows = await db
      .select({ id: section.id })
      .from(section)
      .orderBy(section.position);
    const order = rows.map((row) => row.id).filter((other) => other !== id);
    if (order.length === rows.length)
      throw new InputError('This section was deleted.');
    order.splice(whole(input, 'index'), 0, id);
    await renumber('section', order);
    await rebuildIndex();
  }),
  deleteSection: op<{ id: string }, void>('writer', async (input) => {
    const id = text(input, 'id', { min: 1 });
    const [used] = await db
      .select({ id: article.id })
      .from(article)
      .where(eq(article.sectionId, id))
      .limit(1);
    if (used) throw new InputError('Move or delete its articles first.');
    await db.delete(section).where(eq(section.id, id));
  }),

  /* Changelog. */
  listChanges: op<void, ChangeRow[]>('writer', async () => {
    const rows = await db.select().from(change).orderBy(desc(change.date));
    return rows.map((row) => ({ ...row, updatedAt: row.updatedAt.getTime() }));
  }),
  getChange: op<
    { id: string },
    { change: ChangeRow; assets: EditorData['assets']; links: EditorData['links'] }
  >('writer', async (input) => {
    const [row] = await db
      .select()
      .from(change)
      .where(eq(change.id, text(input, 'id', { min: 1 })));
    if (!row) throw new InputError('This entry was deleted.');
    return {
      change: { ...row, updatedAt: row.updatedAt.getTime() },
      assets: { ...(await assetsFor(parseMarkdown(row.body))), drawings },
      links: await linkTargets()
    };
  }),
  createChange: op<void, { id: string }>('writer', async () => {
    const [row] = await db
      .insert(change)
      .values({
        slug: `entry-${crypto.randomUUID().slice(0, 8)}`,
        date: new Date().toISOString().slice(0, 10),
        type: 'Added',
        title: 'Untitled entry'
      })
      .returning({ id: change.id });
    return { id: row!.id };
  }),
  saveChange: op<
    ChangeDraft & { id: string; revision: number; status: 'draft' | 'published' },
    { revision: number }
  >('writer', async (input) => {
    const id = text(input, 'id', { min: 1 });
    const base = whole(input, 'revision');
    const values = readChange(input);
    await changeSlugFree(values.slug, id);
    const [row] = await db
      .update(change)
      .set({
        ...values,
        status: oneOf(input, 'status', ['draft', 'published']),
        revision: base + 1,
        updatedAt: new Date()
      })
      .where(and(eq(change.id, id), eq(change.revision, base)))
      .returning({ revision: change.revision });
    if (!row)
      throw new InputError(
        'Someone else changed this entry. Copy your text, reload the page, and add it again.'
      );
    return row;
  }),
  deleteChange: op<{ id: string }, void>('writer', async (input) => {
    await db.delete(change).where(eq(change.id, text(input, 'id', { min: 1 })));
  }),

  /* Search words. */
  listSynonyms: op<void, SynonymGroup[]>('writer', () =>
    db
      .select({ id: synonym.id, terms: synonym.terms })
      .from(synonym)
      .orderBy(asc(synonym.createdAt))
  ),
  saveSynonym: op<{ id?: string; terms: string[] }, { id: string }>(
    'writer',
    async (input) => {
      const terms = [
        ...new Set(
          list(input, 'terms', 20)
            .map((term) => String(term).toLowerCase().replace(/\s+/g, ' ').trim().slice(0, 40))
            .filter(Boolean)
        )
      ];
      if (terms.length < 2)
        throw new InputError('Enter 2 or more words that mean the same thing.');
      const id = text(input, 'id');
      if (id) await db.update(synonym).set({ terms }).where(eq(synonym.id, id));
      const [row] = id
        ? [{ id }]
        : await db.insert(synonym).values({ terms }).returning({ id: synonym.id });
      await rebuildIndex();
      return row!;
    }
  ),
  deleteSynonym: op<{ id: string }, void>('writer', async (input) => {
    await db.delete(synonym).where(eq(synonym.id, text(input, 'id', { min: 1 })));
    await rebuildIndex();
  }),
  listGaps: op<void, Gap[]>('writer', () => listGaps()),
  closeGap: op<{ queries: string[] }, void>('writer', async (input) => {
    const queries = list(input, 'queries', 100).map(String);
    await db
      .update(search)
      .set({ isHandled: true })
      .where(sql`${search.query} in (select value from json_each(${JSON.stringify(queries)}))`);
  }),

  /* Feedback and messages. */
  listFeedback: op<void, FeedbackItem[]>('writer', async () => {
    const rows = await db
      .select({
        id: feedback.id,
        kind: feedback.kind,
        isHelpful: feedback.isHelpful,
        text: feedback.text,
        name: feedback.name,
        email: feedback.email,
        query: feedback.query,
        status: feedback.status,
        note: feedback.note,
        createdAt: feedback.createdAt,
        articleTitle: article.title,
        articleSlug: article.slug,
        articleKind: section.kind
      })
      .from(feedback)
      .leftJoin(article, eq(feedback.articleId, article.id))
      .leftJoin(section, eq(article.sectionId, section.id))
      .orderBy(desc(feedback.createdAt))
      .limit(500);
    return rows.map(({ articleTitle, articleSlug, articleKind, ...row }) => ({
      ...row,
      createdAt: row.createdAt.getTime(),
      article: articleSlug
        ? { title: articleTitle!, path: articlePath(articleKind!, articleSlug) }
        : null
    }));
  }),
  updateFeedback: op<
    { id: string; status: 'new' | 'open' | 'done'; note: string },
    void
  >('writer', async (input) => {
    await db
      .update(feedback)
      .set({
        status: oneOf(input, 'status', ['new', 'open', 'done']),
        note: text(input, 'note', { max: 2000 })
      })
      .where(eq(feedback.id, text(input, 'id', { min: 1 })));
  }),

  /* Pictures already uploaded. */
  listMedia: op<
    void,
    { id: string; name: string; width: number; height: number; sizes: number[]; type: string }[]
  >('writer', () =>
    db
      .select({
        id: media.id,
        name: media.name,
        width: media.width,
        height: media.height,
        sizes: media.sizes,
        type: media.type
      })
      .from(media)
      .orderBy(desc(media.createdAt))
      .limit(60)
  ),

  /* Markdown in and out. */
  exportAll: op<void, { name: string; base64: string }>('writer', async () => {
    const zip = await makeZip(await exportFiles());
    let binary = '';
    for (let i = 0; i < zip.length; i += 8192)
      binary += String.fromCharCode(...zip.subarray(i, i + 8192));
    return {
      name: `${slugify(config.siteName)}-${new Date().toISOString().slice(0, 10)}.zip`,
      base64: btoa(binary)
    };
  }),
  previewImport: op<{ files: ImportFile[] }, ImportPlan[]>('writer', async (input) =>
    (await planImport(readFiles(input))).map((item) => item.plan)
  ),
  /** Imported files become drafts. Nothing is published by importing. */
  applyImport: op<{ files: ImportFile[] }, { added: number; changed: number }>(
    'writer',
    async (input, actor) => {
      const items = await planImport(readFiles(input));
      let added = 0;
      let changed = 0;
      for (const item of items) {
        if (item.plan.action === 'new') {
          await db.insert(article).values({
            ...item.draft,
            slug: await freeSlug(item.draft.slug),
            sectionId: item.sectionId,
            position: item.order ?? 999,
            ownerId: actor.id,
            updatedBy: actor.id
          });
          added++;
        } else if (item.plan.action === 'change') {
          const row = item.existing!;
          if (row.isDirty || !row.publishedVersionId)
            await keepVersion(
              row.id,
              { title: row.title, summary: row.summary, slug: row.slug, body: row.body },
              row.updatedBy,
              'Draft from before an import'
            );
          await saveArticle({ id: row.id, revision: row.revision, ...item.draft }, actor);
          changed++;
        }
      }
      return { added, changed };
    }
  ),

  /* People and settings: owners only. */
  listPeople: op<void, { people: Person[]; invites: InviteItem[] }>('owner', async () => {
    const [people, invites] = await Promise.all([
      db
        .select()
        .from(user)
        .where(inArray(user.role, ['owner', 'writer']))
        .orderBy(asc(user.createdAt)),
      db
        .select()
        .from(invite)
        .where(isNull(invite.usedAt))
        .orderBy(desc(invite.createdAt))
    ]);
    return {
      people: people.map((person) => ({
        id: person.id,
        name: person.name,
        email: person.email,
        role: person.role as Role,
        joinedAt: person.createdAt.getTime()
      })),
      invites: invites.map((item) => ({
        id: item.id,
        email: item.email,
        role: item.role,
        expiresAt: item.expiresAt.getTime(),
        isExpired: item.expiresAt.getTime() < Date.now()
      }))
    };
  }),
  invitePerson: op<
    { email: string; role: Role },
    { link: string; emailed: boolean }
  >('owner', async (input, actor) => {
    const email = text(input, 'email', { max: 254 }).toLowerCase();
    if (!isEmail(email)) throw new InputError('Enter an email address like sam@example.com.');
    const role = oneOf(input, 'role', ['owner', 'writer']);
    const [existing] = await db
      .select({ role: user.role })
      .from(user)
      .where(eq(user.email, email));
    if (existing?.role === 'owner' || existing?.role === 'writer')
      throw new InputError(`${email} is already on the team.`);
    if (!(await withinLimit(`invite:${actor.id}`, 20, HOUR)))
      throw new InputError('That’s 20 invitations in an hour. Try again later.');
    const token = [...crypto.getRandomValues(new Uint8Array(24))]
      .map((byte) => byte.toString(16).padStart(2, '0'))
      .join('');
    // A new link replaces any older one for the same person.
    await db.batch([
      db.delete(invite).where(and(eq(invite.email, email), isNull(invite.usedAt))),
      db.insert(invite).values({
        email,
        role,
        tokenHash: await digest(token),
        invitedBy: actor.id,
        expiresAt: new Date(Date.now() + config.limits.inviteDays * DAY)
      })
    ]);
    const link = siteUrl(`/invite/${token}`);
    const { sent } = await sendMail({
      to: email,
      subject: `${actor.name} invited you to ${config.siteName}`,
      lines: [
        `${actor.name} asked you to help write ${config.siteName}, as ${role === 'owner' ? 'an owner' : 'a writer'}.`,
        `This link works once, for ${config.limits.inviteDays} days. If you weren’t expecting it, you can ignore this email.`
      ],
      action: { label: 'Join the team', href: link }
    });
    return { link, emailed: sent };
  }),
  revokeInvite: op<{ id: string }, void>('owner', async (input) => {
    await db.delete(invite).where(eq(invite.id, text(input, 'id', { min: 1 })));
  }),
  setRole: op<{ id: string; role: Role }, void>('owner', async (input, actor) => {
    const id = text(input, 'id', { min: 1 });
    if (id === actor.id) throw new InputError('Ask another owner to change your role.');
    await db
      .update(user)
      .set({ role: oneOf(input, 'role', ['owner', 'writer']) })
      .where(eq(user.id, id));
  }),
  removePerson: op<{ id: string }, void>('owner', async (input, actor) => {
    const id = text(input, 'id', { min: 1 });
    if (id === actor.id) throw new InputError('Ask another owner to remove you.');
    const [person] = await db.select().from(user).where(eq(user.id, id));
    if (person && team.ownerEmails.includes(person.email))
      throw new InputError(
        'This address is listed as an owner in the config file. Remove it there first.'
      );
    await db.batch([
      db.update(user).set({ role: 'removed' }).where(eq(user.id, id)),
      db.delete(session).where(eq(session.userId, id))
    ]);
  }),
  getSettings: op<
    void,
    { emailsToday: number; ownerEmails: string[]; messageEmails: string[] }
  >('owner', async () => ({
    ...team,
    emailsToday: await emailsToday()
  }))
};

export type Ops = typeof ops;
export type OpName = keyof Ops;
export type OpInput<K extends OpName> = Parameters<Ops[K]['run']>[0];
export type OpOutput<K extends OpName> = Awaited<ReturnType<Ops[K]['run']>>;

/** Runs 1 studio function for a person, after checking their role. */
export async function runOp(
  name: string,
  input: unknown,
  actor: Actor | null
): Promise<unknown> {
  if (!Object.hasOwn(ops, name)) throw new InputError('Unknown request.');
  const found = ops[name as OpName] as Op<unknown, unknown>;
  if (!actor) throw new InputError('Sign in to continue.');
  if (actor.role !== 'owner' && (actor.role !== 'writer' || found.role === 'owner'))
    throw new InputError('Only an owner can do this.');
  // The studio can afford to ask the database each time, and it writes.
  await recover();
  return (await found.run(input, actor)) ?? none;
}
