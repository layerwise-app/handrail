import { createFileRoute, getRouteApi, Link } from '@tanstack/react-router';
import { LightFinder } from '~/components/device/LightFinder';
import { HomeDrawing } from '~/components/reader/HomeDrawing';
import { SmartLink } from '~/components/reader/Inline';
import { Search } from '~/components/reader/Search';
import { photos } from '~/content/photos';
import { config } from '~/handrail.config';
import { longDate } from '~/lib/dates';
import { siteUrl } from '~/lib/site';
import { loadHome } from '~/server/public.functions';
import { seo } from '~/utils/seo';

export const Route = createFileRoute('/_site/')({
  loader: () => loadHome(),
  head: () =>
    seo({
      title: `${config.siteName}: find the fix`,
      description: config.description,
      path: '/',
      jsonLd: {
        '@context': 'https://schema.org',
        '@type': 'WebSite',
        name: config.siteName,
        url: siteUrl('/'),
        potentialAction: {
          '@type': 'SearchAction',
          target: `${siteUrl('/search')}?q={search_term_string}`,
          'query-input': 'required name=search_term_string'
        }
      }
    }),
  component: Home
});

const site = getRouteApi('/_site');
const examples = ['slow water', 'orange light', 'new filter', 'refund'];

function Home() {
  const { contents, indexVersion } = site.useLoaderData();
  const { changes, assets } = Route.useLoaderData();
  const help = contents.filter((section) => section.kind === 'help');
  const developer = contents.find((section) => section.kind === 'developer');
  const photo = photos['fill-glass']!;
  return (
    <div className='home'>
      <div className='home-top'>
        <div>
          <h1 className='home-title'>Find the fix, then get back to the sink.</h1>
          <p className='home-lede'>
            Type what you see or want to do. You’ll land on the exact step, not at the top of a
            long page.
          </p>
          <Search indexVersion={indexVersion} placeholder='Water is slow' />
          <p className='home-tries'>
            Try
            {examples.map((example) => (
              <a
                key={example}
                className='link'
                href={`/search?q=${encodeURIComponent(example)}`}
              >
                {example}
              </a>
            ))}
          </p>
          <HomeDrawing assets={assets} contents={contents} />
        </div>
        <section className='home-finder' aria-labelledby='finder-title'>
          <h2 id='finder-title'>What does your light show?</h2>
          <LightFinder />
        </section>
      </div>

      <div className='home-lower'>
        <section id='contents' style={{ scrollMarginTop: '5rem' }}>
          <h2>Contents</h2>
          {help.map((section, i) => (
            <div key={section.id} id={section.id} className='toc-section'>
              <div>
                <h3>
                  <span>{i + 1}</span>
                  {section.title}
                </h3>
                <p>{section.summary}</p>
              </div>
              <ul className='toc-list'>
                {section.articles.map((article) => (
                  <li key={article.slug}>
                    <SmartLink href={article.path}>{article.title}</SmartLink>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </section>
        <aside className='home-margin'>
          <div className='home-photo'>
            <img
              src='/photos/fill-glass-960.webp'
              srcSet={photo.sizes.map((size) => `/photos/fill-glass-${size}.webp ${size}w`).join(', ')}
              sizes='(max-width: 56rem) 90vw, 19rem'
              width={photo.width}
              height={photo.height}
              alt={photo.alt}
              loading='lazy'
            />
            <Link to='/help/$slug' params={{ slug: 'your-first-glass' }}>
              <strong>New here?</strong>
              From the box to your first glass, in about 40 minutes.
            </Link>
          </div>
          {changes.length ? (
            <section>
              <h2>Newest changes</h2>
              <ul className='changes-short'>
                {changes.map((change) => (
                  <li key={change.slug}>
                    <small>{longDate(change.date)}</small>
                    <Link to='/changelog/$slug' params={{ slug: change.slug }}>
                      {change.title}
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}
          {developer ? (
            <section>
              <h2>{developer.title}</h2>
              <p className='mt-1 text-[0.9375rem] text-muted-foreground'>{developer.summary}</p>
              <p className='mt-2'>
                <SmartLink className='link' href={developer.articles[0]!.path}>
                  Start with the overview
                </SmartLink>
              </p>
            </section>
          ) : null}
        </aside>
      </div>
    </div>
  );
}
