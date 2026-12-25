import { createFileRoute, getRouteApi, notFound, redirect } from '@tanstack/react-router';
import { ArticleView } from '~/components/reader/ArticleView';
import { structuredData } from '~/components/reader/structured';
import { NotFound } from '~/components/NotFound';
import { config } from '~/handrail.config';
import { loadArticle } from '~/server/public.functions';
import { seo } from '~/utils/seo';

export const Route = createFileRoute('/_site/developers/$slug')({
  notFoundComponent: () => <NotFound />,
  loader: async ({ params }) => {
    const result = await loadArticle({ data: { slug: params.slug, kind: 'developer' } });
    if (result.type === 'moved') throw redirect({ href: result.path, statusCode: 301 });
    if (result.type === 'missing') throw notFound();
    return result.article;
  },
  head: ({ loaderData }) =>
    loaderData
      ? seo({
          title: `${loaderData.title} | ${config.siteName}`,
          description: loaderData.summary,
          path: loaderData.path,
          image: `/share${loaderData.path}.png`,
          imageAlt: loaderData.title,
          type: 'article',
          markdown: `${loaderData.path}.md`,
          jsonLd: structuredData(loaderData)
        })
      : {},
  component: Page
});

const site = getRouteApi('/_site');

function Page() {
  const article = Route.useLoaderData();
  return <ArticleView key={article.id} article={article} contents={site.useLoaderData().contents} />;
}
