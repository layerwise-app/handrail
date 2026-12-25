import { createFileRoute, getRouteApi } from '@tanstack/react-router';
import { SmartLink } from '~/components/reader/Inline';
import { HitBody, hitHref, Nothing } from '~/components/reader/Search';
import { config } from '~/handrail.config';
import { markOnArrival, reportSearch } from '~/search/client';
import { loadResults } from '~/server/public.functions';
import { seo } from '~/utils/seo';

export const Route = createFileRoute('/_site/search')({
  validateSearch: (search: Record<string, unknown>): { q?: string } =>
    search.q ? { q: String(search.q).slice(0, 120) } : {},
  loaderDeps: ({ search }) => ({ q: search.q ?? '' }),
  loader: ({ deps }) =>
    deps.q ? loadResults({ data: { query: deps.q } }) : { hits: [], terms: [] },
  head: () => seo({ title: `Search | ${config.siteName}`, noindex: true }),
  component: Results
});

const site = getRouteApi('/_site');

function Results() {
  const { q = '' } = Route.useSearch();
  const { hits, terms } = Route.useLoaderData();
  const { contents } = site.useLoaderData();
  const set = new Set(terms);
  return (
    <div className='page'>
      <h1 className='title'>{q ? `Answers for “${q}”` : 'Search'}</h1>
      <form action='/search' className='mt-6 flex max-w-xl gap-2'>
        <input
          type='search'
          name='q'
          key={q}
          defaultValue={q}
          className='input'
          aria-label={`Search ${config.product} help`}
        />
        <button className='button primary'>Search</button>
      </form>
      {q && hits.length ? (
        <>
          <p className='mt-6 text-muted-foreground'>
            {hits.length} {hits.length === 1 ? 'answer' : 'answers'}, best first
          </p>
          <ol className='results !mt-2'>
            {hits.map((hit) => (
              <li
                key={hit.article.p}
                onClickCapture={() => {
                  markOnArrival(set);
                  reportSearch({ query: q, results: hits.length, opened: hitHref(hit), counted: true });
                }}
              >
                <SmartLink
                  className='hit'
                  href={hitHref(hit)}
                >
                  <HitBody hit={hit} terms={set} />
                </SmartLink>
              </li>
            ))}
          </ol>
        </>
      ) : q ? (
        <div className='mt-8 border-t-2 border-foreground [&>.search-note]:px-0'>
          <Nothing query={q} />
          <h2 className='mt-6 text-xl'>Or start from a section</h2>
          <ul className='mt-2'>
            {contents.map((section) => (
              <li key={section.id} className='border-b py-2.5'>
                <a className='link' href={`/#${section.kind === 'help' ? section.id : 'contents'}`}>
                  {section.title}
                </a>{' '}
                <span className='text-muted-foreground'>{section.summary}</span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </div>
  );
}
