import { createFileRoute, notFound } from '@tanstack/react-router';
import { NotFound } from '~/components/NotFound';

/** Any other address: "This page isn't here", inside the site's own frame. */
export const Route = createFileRoute('/_site/$')({
  notFoundComponent: () => <NotFound />,
  loader: () => {
    throw notFound();
  }
});
