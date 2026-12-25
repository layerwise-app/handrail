import { createFileRoute, Link, notFound } from '@tanstack/react-router';
import { Blocks } from '~/components/reader/Blocks';
import { AssetContext } from '~/components/reader/Figure';
import { NotFound } from '~/components/NotFound';
import { config } from '~/handrail.config';
import { longDate } from '~/lib/dates';
import { siteUrl } from '~/lib/site';
import { loadChange } from '~/server/public.functions';
import { seo } from '~/utils/seo';

export const Route = createFileRoute('/_site/changelog/$slug')({
  notFoundComponent: () => <NotFound />,
  loader: async ({ params }) => {
    const change = await loadChange({ data: { slug: params.slug } });
    if (!change) throw notFound();
    return change;
  },
  head: ({ loaderData }) =>
    loaderData
      ? seo({
          title: `${loaderData.title} | ${config.siteName}`,
          description: loaderData.summary,
          path: `/changelog/${loaderData.slug}`,
          image: `/share/changelog/${loaderData.slug}.png`,
          imageAlt: loaderData.title,
          type: 'article',
          jsonLd: {
            '@context': 'https://schema.org',
            '@type': 'Article',
            headline: loaderData.title,
            description: loaderData.summary,
            datePublished: loaderData.date,
            url: siteUrl(`/changelog/${loaderData.slug}`),
            author: { '@type': 'Organization', name: config.product }
          }
        })
      : {},
  component: Entry
});

function Entry() {
  const change = Route.useLoaderData();
  return (
    <article className='page article-body'>
      <p className='crumbs'>
        <Link to='/changelog'>Changelog</Link>
      </p>
      <h1 className='title'>{change.title}</h1>
      <p className='lede'>{change.summary}</p>
      <div className='article-meta items-center'>
        <time dateTime={change.date}>{longDate(change.date)}</time>
        <span className={`tag ${change.type === 'Added' ? 'on' : change.type === 'Fixed' ? 'dashed' : ''}`}>
          {change.type}
        </span>
        <span>{change.area}</span>
      </div>
      <AssetContext value={change.assets}>
        <div className='prose max-w-[41.5rem]'>
          <Blocks blocks={change.blocks} />
        </div>
      </AssetContext>
      <nav className='pager !mt-16' aria-label='Newer and older'>
        {change.newer ? (
          <Link to='/changelog/$slug' params={{ slug: change.newer.slug }}>
            <small>Newer</small>
            {change.newer.title}
          </Link>
        ) : null}
        {change.older ? (
          <Link to='/changelog/$slug' params={{ slug: change.older.slug }} className='next'>
            <small>Older</small>
            {change.older.title}
          </Link>
        ) : null}
      </nav>
    </article>
  );
}
