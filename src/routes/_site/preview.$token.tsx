import { createFileRoute, notFound } from '@tanstack/react-router';
import { NotFound } from '~/components/NotFound';
import { Blocks } from '~/components/reader/Blocks';
import { AssetContext } from '~/components/reader/Figure';
import { loadPreview } from '~/server/public.functions';
import { ago } from '~/lib/dates';
import { seo } from '~/utils/seo';

export const Route = createFileRoute('/_site/preview/$token')({
  notFoundComponent: () => <NotFound />,
  loader: async ({ params }) => {
    const draft = await loadPreview({ data: { token: params.token } });
    if (!draft) throw notFound();
    return draft;
  },
  headers: () => ({ 'cache-control': 'private, no-store', 'x-robots-tag': 'noindex' }),
  head: ({ loaderData }) => {
    const base = seo({ title: loaderData ? `Draft: ${loaderData.title}` : 'Draft', noindex: true });
    // The address is the key, so it isn't passed on to other sites.
    return { ...base, meta: [...base.meta, { name: 'referrer', content: 'no-referrer' }] };
  },
  component: Preview
});

function Preview() {
  const draft = Route.useLoaderData();
  const { token } = Route.useParams();
  return (
    <>
      <p className='banner'>
        This is a draft, saved {ago(draft.updatedAt)}. Only people with this link can see it.
      </p>
      <div className='page !max-w-[64rem]'>
        <p className='crumbs'>{draft.sectionTitle}</p>
        <h1 className='title'>{draft.title}</h1>
        <p className='lede'>{draft.summary}</p>
        <div className='article-meta' />
        <AssetContext value={{ ...draft.assets, mediaQuery: `?preview=${token}` }}>
          <div className='article-body prose'>
            <Blocks blocks={draft.blocks} />
          </div>
        </AssetContext>
      </div>
    </>
  );
}
