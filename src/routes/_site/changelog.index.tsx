import { createFileRoute, Link, notFound } from '@tanstack/react-router';
import { NotFound } from '~/components/NotFound';
import { config } from '~/handrail.config';
import { longDate } from '~/lib/dates';
import { loadChanges } from '~/server/public.functions';
import { seo } from '~/utils/seo';

export const Route = createFileRoute('/_site/changelog/')({
  notFoundComponent: () => <NotFound />,
  loader: () => {
    if (!config.parts.changelog) throw notFound();
    return loadChanges({ data: {} });
  },
  head: () =>
    seo({
      title: `Changelog | ${config.siteName}`,
      description: `What’s new in ${config.product}: the app, the software, and the product.`,
      path: '/changelog',
      feed: '/changelog/feed.xml'
    }),
  component: Changelog
});

function Changelog() {
  const changes = Route.useLoaderData();
  return (
    <div className='page'>
      <h1 className='title'>Changelog</h1>
      <p className='lede'>
        What’s new in the app, the software, and the product. Follow it with{' '}
        <a className='link' href='/changelog/feed.xml'>
          RSS
        </a>
        .
      </p>
      {changes.length ? (
        <ol className='change-list'>
          {changes.map((change) => (
            <li key={change.slug} className='change'>
              <div className='change-date'>
                <time dateTime={change.date}>{longDate(change.date)}</time>
              </div>
              <div>
                <h2>
                  <Link to='/changelog/$slug' params={{ slug: change.slug }}>
                    {change.title}
                  </Link>
                </h2>
                <p>{change.summary}</p>
                <p className='flex gap-2'>
                  <span className={`tag ${change.type === 'Added' ? 'on' : change.type === 'Fixed' ? 'dashed' : ''}`}>
                    {change.type}
                  </span>
                  <span className='text-[0.9375rem] text-muted-foreground'>{change.area}</span>
                </p>
              </div>
            </li>
          ))}
        </ol>
      ) : (
        <p className='mt-8 border-t-2 border-foreground pt-4'>No changes yet.</p>
      )}
    </div>
  );
}
