import type { Call } from '~/components/studio/context';
import { drawings } from '~/content/drawings';
import { sampleSections, sampleSynonyms } from '~/content/sections';
import { config } from '~/handrail.config';
import { writeFrontmatter } from '~/markdown/frontmatter';
import { slugify } from '~/markdown/ids';
import { parseMarkdown } from '~/markdown/parse';
import { writeMarkdown } from '~/markdown/write';
import { sampleArticles, sampleChanges } from '~/server/sample';
import { makeZip } from '~/server/zip';
import { findProblems } from './checks';
import type { OpName } from './ops';
import type { FeedbackItem, Gap, TreeArticle } from './types';

/*
 * The studio behind /demo. It answers from the sample files in this bundle, so
 * it never asks the server for anything and has nothing to write to.
 */

export const demoMe = { name: 'Noor Haddad', email: 'noor@example.com', role: 'owner' as const };
const people = [
  { id: 'noor', name: 'Noor Haddad' },
  { id: 'eli', name: 'Eli Brandt' },
  { id: 'priya', name: 'Priya Raman' }
];
export const demoMessage = 'This is the demo, so nothing is saved.';

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
const articles = sampleArticles();
const changes = sampleChanges().sort((a, b) => b.date.localeCompare(a.date));
const pathOf = (section: string, slug: string) =>
  `/${sampleSections.find((item) => item.id === section)?.kind === 'developer' ? 'developers' : 'help'}/${slug}`;

/** The same made-up number for the same word, every time. */
const seeded = (text: string, max: number) =>
  [...text].reduce((sum, char) => (sum * 31 + char.charCodeAt(0)) % 9973, 7) % max;

const changedDraft = 'slow-water-flow';
const treeRow = (article: (typeof articles)[number]): TreeArticle => {
  const views = 40 + seeded(article.slug, 900);
  const votes = Math.round(views / 14);
  const yes = Math.round(votes * (0.62 + seeded(article.slug, 34) / 100));
  const isChanged = article.slug === changedDraft;
  return {
    id: article.slug,
    title: article.title,
    slug: article.slug,
    status: isChanged ? 'changed' : 'published',
    updatedAt: isChanged ? Date.now() - 2 * HOUR : Date.parse(`${article.changed}T12:00:00Z`),
    updatedBy: people[seeded(article.slug, 3)]!.name,
    views,
    yes,
    no: votes - yes,
    owner: people[seeded(article.slug, 3)]!.name
  };
};

const gaps: Gap[] = [
  { label: 'descale', queries: [{ query: 'descale', count: 9 }, { query: 'descaling', count: 4 }, { query: 'limescale on filter', count: 2 }], count: 15, reason: 'nothing', lastAt: Date.now() - 3 * HOUR },
  { label: 'fridge ice maker', queries: [{ query: 'fridge ice maker', count: 6 }, { query: 'ice maker line', count: 3 }], count: 9, reason: 'nothing', lastAt: Date.now() - 20 * HOUR },
  { label: 'alexa', queries: [{ query: 'alexa', count: 5 }], count: 5, reason: 'nothing', lastAt: Date.now() - 2 * DAY },
  { label: 'ro system', queries: [{ query: 'ro system', count: 7 }, { query: 'reverse osmosis', count: 4 }], count: 11, reason: 'ignored', lastAt: Date.now() - 5 * HOUR },
  { label: 'gift receipt', queries: [{ query: 'gift receipt', count: 3 }], count: 3, reason: 'ignored', lastAt: Date.now() - 4 * DAY }
];

const link = (slug: string) => {
  const found = articles.find((article) => article.slug === slug)!;
  return { title: found.title, path: pathOf(found.section, slug) };
};
const blank = { name: '', email: '', query: '', note: '', isHelpful: null };
const feedback: FeedbackItem[] = [
  { ...blank, id: 'f1', kind: 'message', name: 'Marta', email: 'marta@example.com', query: 'fridge ice maker', status: 'new', createdAt: Date.now() - HOUR, article: null, text: 'Can I run a second line from the filter to the ice maker in my fridge? I have about 6 feet between them.' },
  { ...blank, id: 'f2', kind: 'answer', isHelpful: false, status: 'new', createdAt: Date.now() - 5 * HOUR, article: link('connect-to-wifi'), text: 'My router has 1 name for both bands and I can’t tell which one I’m on.' },
  { ...blank, id: 'f3', kind: 'answer', isHelpful: true, status: 'new', createdAt: Date.now() - 9 * HOUR, article: link('replace-the-main-cartridge'), text: 'The part about the shipping cap saved me a call.' },
  { ...blank, id: 'f4', kind: 'message', name: 'Dev', email: 'dev@example.com', status: 'open', note: 'Eli is checking with the warehouse.', createdAt: Date.now() - 2 * DAY, article: null, text: 'The box came without the thin liner. Everything else is there.' },
  { ...blank, id: 'f5', kind: 'answer', isHelpful: false, status: 'done', note: 'Added the photo of 2 aerators.', createdAt: Date.now() - 12 * DAY, article: link('slow-water-flow'), text: 'What is an aerator? A picture would help.' },
  ...['light-patterns', 'pair-the-tap-sensor', 'flush-a-new-filter'].map((slug, i) => ({
    ...blank, id: `v${i}`, kind: 'answer' as const, isHelpful: i !== 1, status: 'new' as const, createdAt: Date.now() - (i + 1) * 7 * HOUR, article: link(slug), text: ''
  }))
];

const links = () =>
  articles.map((article) => ({
    path: pathOf(article.section, article.slug),
    title: article.title,
    isPublished: true
  }));

function find(id: string) {
  const found = articles.find((article) => article.slug === id);
  if (!found) throw new Error('This article isn’t in the demo.');
  return found;
}
/** The live text of an article is its file. An older version has its last part missing. */
const olderBody = (body: string) => writeMarkdown(parseMarkdown(body).slice(0, -1));

const reads: { [K in OpName]?: (input: never) => unknown } = {
  overview: () => ({
    me: demoMe,
    counts: { gaps: gaps.length, feedback: feedback.filter((item) => item.text && item.status === 'new').length }
  }),
  tree: () =>
    sampleSections.map((section) => ({
      ...section,
      articles: articles.filter((article) => article.section === section.id).map(treeRow)
    })),
  getArticle: ({ id }: { id: string }) => {
    const { slug, title, summary, body, section } = find(id);
    const home = sampleSections.find((item) => item.id === section)!;
    const row = treeRow(find(id));
    return {
      article: {
        id, slug, title, summary, body,
        revision: 1,
        updatedAt: row.updatedAt,
        updatedBy: row.updatedBy,
        sectionId: section,
        kind: home.kind,
        sectionTitle: home.title,
        ownerId: people.find((person) => person.name === row.owner)!.id,
        isDirty: slug === changedDraft,
        liveSlug: slug,
        previewToken: null
      },
      assets: { drawings, media: {} },
      people,
      links: links()
    };
  },
  checkArticle: ({ id }: { id: string }) =>
    findProblems(find(id), {
      links: links(),
      movedSlugs: [],
      changeSlugs: changes.map((change) => change.slug)
    }),
  listVersions: ({ id }: { id: string }) => {
    const row = treeRow(find(id));
    return [
      { id: `${id}:2`, number: 2, kind: 'published', title: row.title, note: '', createdAt: Date.parse(`${find(id).changed}T12:00:00Z`), createdBy: row.updatedBy, isLive: true },
      { id: `${id}:1`, number: 1, kind: 'published', title: row.title, note: 'First version', createdAt: Date.parse(`${find(id).changed}T12:00:00Z`) - 40 * DAY, createdBy: 'Noor Haddad', isLive: false }
    ];
  },
  getVersion: ({ id }: { id: string }) => {
    const [slug = '', number] = id.split(':');
    const { title, summary, body } = find(slug);
    return { title, summary, slug, body: number === '1' ? olderBody(body) : body };
  },
  listChanges: () =>
    changes.map((change) => ({ ...change, id: change.slug, status: 'published', revision: 1, updatedAt: Date.parse(change.date) })),
  getChange: ({ id }: { id: string }) => {
    const change = changes.find((item) => item.slug === id);
    if (!change) throw new Error('This entry isn’t in the demo.');
    return {
      change: { ...change, id, status: 'published', revision: 1, updatedAt: Date.parse(change.date) },
      assets: { drawings, media: {} },
      links: links()
    };
  },
  listSynonyms: () => sampleSynonyms.map((terms, i) => ({ id: String(i), terms })),
  listGaps: () => gaps,
  listFeedback: () => feedback,
  listMedia: () => [],
  listPeople: () => ({
    people: people.map((person, i) => ({
      ...person,
      email: `${person.id}@example.com`,
      role: i ? 'writer' : 'owner',
      joinedAt: Date.parse('2026-02-03') + i * 60 * DAY
    })),
    invites: [{ id: 'i1', email: 'sam@example.com', role: 'writer', expiresAt: Date.now() + 5 * DAY, isExpired: false }]
  }),
  getSettings: () => ({ emailsToday: 3, ownerEmails: ['noor@example.com'], messageEmails: [] }),
  exportAll: async () => {
    const zip = await makeZip(
      articles.map(({ slug, title, summary, section, order, body }) => ({
        name: `articles/${section}/${String(order).padStart(2, '0')}-${slug}.md`,
        text: writeFrontmatter({ title, slug, section, order, summary }, body)
      }))
    );
    let binary = '';
    for (const byte of zip) binary += String.fromCharCode(byte);
    return { name: `${slugify(config.siteName)}-demo.zip`, base64: btoa(binary) };
  }
};

export const demoCall = (async (name: OpName, input: unknown) => {
  const read = Object.hasOwn(reads, name) ? reads[name] : undefined;
  if (!read) throw new Error(demoMessage);
  return structuredClone(await read(input as never));
}) as Call;
