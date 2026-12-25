import { createFileRoute } from '@tanstack/react-router';

/** Every studio screen. The layout in dashboard.tsx reads the address and draws it. */
export const Route = createFileRoute('/dashboard/$')({ component: () => null });
