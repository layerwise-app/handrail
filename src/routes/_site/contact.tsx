import { createFileRoute, getRouteApi, notFound } from '@tanstack/react-router';
import { ContactForm } from '~/components/reader/Forms';
import { NotFound } from '~/components/NotFound';
import { config } from '~/handrail.config';
import { seo } from '~/utils/seo';

export const Route = createFileRoute('/_site/contact')({
  notFoundComponent: () => <NotFound />,
  validateSearch: (search: Record<string, unknown>): { q?: string; sent?: boolean; error?: string } => ({
    ...(search.q ? { q: String(search.q).slice(0, 80) } : {}),
    ...(search.sent ? { sent: true } : {}),
    ...(search.error ? { error: String(search.error).slice(0, 20) } : {})
  }),
  beforeLoad: () => {
    if (!config.parts.contact) throw notFound();
  },
  head: () =>
    seo({
      title: `Contact | ${config.siteName}`,
      description: `Write to the ${config.product} team. A person answers within ${config.support.reply}.`,
      path: '/contact'
    }),
  component: Contact
});

const site = getRouteApi('/_site');
/** Shown when the form was sent without JavaScript and something was missing. */
const failures: Record<string, string> = {
  fields: 'Fill in all 3 fields, with an email address like sam@example.com.',
  limit: 'That’s a lot of messages in 1 hour. Try again later.'
};

function Contact() {
  const { q = '', sent = false, error = '' } = Route.useSearch();
  const { indexVersion } = site.useLoaderData();
  return (
    <div className='page'>
      <h1 className='title'>Write to us</h1>
      <p className='lede max-w-[41.5rem]'>
        A person answers within {config.support.reply}, {config.support.hours}.
      </p>
      {q ? (
        <p className='mt-4 border-l-2 border-foreground pl-4'>
          You searched for “{q}”. We’ll see that with your message, and use it to fill the gap.
        </p>
      ) : null}
      <ContactForm
        query={q}
        indexVersion={indexVersion}
        sent={sent}
        failure={failures[error] ?? ''}
      />
    </div>
  );
}
