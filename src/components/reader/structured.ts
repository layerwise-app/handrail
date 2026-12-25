import { config } from '~/handrail.config';
import { siteUrl } from '~/lib/site';
import { plain } from '~/markdown/inline';
import type { Block } from '~/markdown/types';
import { blockText } from '~/markdown/write';
import type { ArticlePage } from '~/server/public';

/**
 * Structured data that matches the page: HowTo when the article is mostly 1
 * set of steps, FAQPage when it's questions and answers, Article otherwise.
 */
export function structuredData(article: ArticlePage) {
  const url = siteUrl(article.path);
  const crumbs = {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      { '@type': 'ListItem', position: 1, name: config.siteName, item: siteUrl('/') },
      { '@type': 'ListItem', position: 2, name: article.title, item: url }
    ]
  };
  const steps = article.blocks.filter((block) => block.type === 'steps');
  const questions = article.blocks.filter(
    (block): block is Extract<Block, { type: 'details' }> =>
      block.type === 'details' && block.title.endsWith('?')
  );
  const shared = {
    '@context': 'https://schema.org',
    url,
    image: siteUrl(`/share${article.path}.png`),
    dateModified: new Date(article.changedAt).toISOString()
  };
  if (steps.length === 1 && steps[0]!.type === 'steps' && steps[0]!.items.length >= 3)
    return [
      crumbs,
      {
        ...shared,
        '@type': 'HowTo',
        name: article.title,
        description: article.summary,
        step: steps[0]!.items.map((step, i) => {
          const text = step.blocks.map(blockText).join(' ');
          const first = step.blocks[0];
          const lead = first?.type === 'para' && first.c[0]?.t === 'strong' ? plain(first.c[0].c) : '';
          return {
            '@type': 'HowToStep',
            position: i + 1,
            ...(lead ? { name: lead.replace(/\.$/, '') } : {}),
            text,
            url: `${url}#${step.id}`
          };
        })
      }
    ];
  if (questions.length >= 3)
    return [
      crumbs,
      {
        ...shared,
        '@type': 'FAQPage',
        name: article.title,
        mainEntity: questions.map((question) => ({
          '@type': 'Question',
          name: question.title,
          acceptedAnswer: {
            '@type': 'Answer',
            text: question.blocks.map(blockText).join(' ')
          }
        }))
      }
    ];
  return [
    crumbs,
    {
      ...shared,
      '@type': article.kind === 'developer' ? 'TechArticle' : 'Article',
      headline: article.title,
      description: article.summary,
      author: { '@type': 'Organization', name: config.product }
    }
  ];
}
