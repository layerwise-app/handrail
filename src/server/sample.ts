import { readFrontmatter } from '~/markdown/frontmatter';

/**
 * The Markdown files a new project starts with. They're read once, when the
 * database is empty; after that, articles are edited in the studio.
 */
const files = {
  ...import.meta.glob<string>('../content/help/**/*.md', {
    query: '?raw',
    import: 'default',
    eager: true
  }),
  ...import.meta.glob<string>('../content/developers/*.md', {
    query: '?raw',
    import: 'default',
    eager: true
  })
};
const changeFiles = import.meta.glob<string>('../content/changelog/*.md', {
  query: '?raw',
  import: 'default',
  eager: true
});

export type SampleArticle = {
  slug: string;
  section: string;
  order: number;
  title: string;
  summary: string;
  body: string;
  isPublished: boolean;
  changed: string;
};

export function sampleArticles(): SampleArticle[] {
  return Object.values(files)
    .map((source) => {
      const { data, body } = readFrontmatter(source);
      return {
        slug: data.slug!,
        section: data.section!,
        order: Number(data.order),
        title: data.title!,
        summary: data.summary ?? '',
        body,
        isPublished: data.status !== 'draft',
        changed: data.changed ?? '2026-01-01'
      };
    })
    .sort((a, b) => a.order - b.order);
}

export function sampleChanges() {
  return Object.values(changeFiles).map((source) => {
    const { data, body } = readFrontmatter(source);
    return {
      slug: data.slug!,
      date: data.date!,
      type: data.type as 'Added' | 'Changed' | 'Fixed',
      area: data.area ?? '',
      title: data.title!,
      summary: data.summary ?? '',
      body
    };
  });
}
