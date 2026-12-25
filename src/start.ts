import { createCsrfMiddleware, createStart } from '@tanstack/react-start';

/**
 * Requests that change something must come from this site. Session cookies
 * allow cross-site use so the preview works, so this check matters.
 */
const csrf = createCsrfMiddleware({
  filter: ({ request, handlerType }) =>
    handlerType === 'serverFn' ||
    (request.method === 'POST' && new URL(request.url).pathname.startsWith('/api/studio/'))
});

export const startInstance = createStart(() => ({ requestMiddleware: [csrf] }));
