import { createFileRoute } from '@tanstack/react-router';

/** The first screen. The layout in dashboard.tsx draws it. */
export const Route = createFileRoute('/dashboard/')({ component: () => null });
