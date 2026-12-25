import { createFileRoute, Outlet } from '@tanstack/react-router';
import { Shell } from '~/components/reader/Shell';
import { loadShell } from '~/server/public.functions';

/** The frame around every public page. */
export const Route = createFileRoute('/_site')({
  loader: () => loadShell(),
  staleTime: 60_000,
  component: () => (
    <Shell data={Route.useLoaderData()}>
      <Outlet />
    </Shell>
  )
});
