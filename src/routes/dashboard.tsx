import { createFileRoute, redirect, useLocation, useNavigate } from '@tanstack/react-router';
import { StudioApp } from '~/components/studio/StudioApp';
import type { Call } from '~/components/studio/context';
import { config } from '~/handrail.config';
import { signOut } from '~/lib/auth-client';
import { getMe } from '~/lib/auth.functions';
import { studioCall } from '~/studio/studio.functions';
import { seo } from '~/utils/seo';

/** The studio, for the team. The server checks the role again in every function. */
export const Route = createFileRoute('/dashboard')({
  beforeLoad: async () => {
    const me = await getMe();
    if (!me) throw redirect({ to: '/sign-in' });
    return { me };
  },
  head: () => seo({ title: `Studio | ${config.siteName}`, noindex: true }),
  headers: () => ({ 'cache-control': 'private, no-store' }),
  component: Studio
});

const call = (async (name: string, input?: unknown) => {
  const result = await studioCall({ data: { name, input } });
  if (!result.ok) throw new Error(result.error);
  return JSON.parse(result.json) as unknown;
}) as Call;

function Studio() {
  const { me } = Route.useRouteContext();
  const path = useLocation({ select: (location) => location.pathname });
  const navigate = useNavigate();
  return (
    <StudioApp
      base='/dashboard'
      path={path.replace(/^\/dashboard\/?/, '')}
      me={me}
      call={call}
      onSignOut={() => void signOut().then(() => navigate({ to: '/sign-in' }))}
    />
  );
}
