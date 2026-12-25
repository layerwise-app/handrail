import { createFileRoute, notFound, useLocation } from '@tanstack/react-router';
import { StudioApp } from '~/components/studio/StudioApp';
import { config } from '~/handrail.config';
import { demoCall, demoMe } from '~/studio/demo';
import { seo } from '~/utils/seo';

/** The studio with sample data. It has no way to reach the database; see src/studio/demo.ts. */
export const Route = createFileRoute('/demo')({
  beforeLoad: () => {
    if (!config.parts.demo) throw notFound();
  },
  head: () => seo({ title: `Studio demo | ${config.siteName}`, noindex: true }),
  component: Demo
});

function Demo() {
  const path = useLocation({ select: (location) => location.pathname });
  return <StudioApp base='/demo' path={path.replace(/^\/demo\/?/, '')} me={demoMe} call={demoCall} />;
}
