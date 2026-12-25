import { config } from '~/handrail.config';
import { sitemapPaths } from '~/lib/site';
import { saveAnswer, saveMessage, type FormResult } from './forms';
import { getArticle, getChanges, getContents } from './public';
import { publishedRows, articlePath, getIndexJson, readOrRecover } from './store';
import { articleMarkdown, llmsText, rss, sitemap } from './text-versions';

/* What the public addresses that aren't pages answer with. */

const respond = (body: string, type: string, maxAge = 300) =>
  new Response(body, {
    headers: {
      'content-type': `${type}; charset=utf-8`,
      'cache-control': `public, max-age=${maxAge}`
    }
  });
export const notHere = () =>
  new Response('Not found\n', {
    status: 404,
    headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store' }
  });

export async function markdownResponse(slug: string, kind: 'help' | 'developer') {
  const result = await getArticle(slug, kind);
  if (result.type === 'missing') return notHere();
  if (result.type === 'moved')
    return new Response(null, { status: 301, headers: { location: `${result.path}.md` } });
  return respond(articleMarkdown(result.article), 'text/markdown');
}

export async function sitemapResponse() {
  const [rows, changes] = await Promise.all([
    readOrRecover(publishedRows, (found) => !found.length),
    getChanges()
  ]);
  return respond(
    sitemap([
      ...sitemapPaths.map((path) => ({ path })),
      ...rows
        .filter((row) => row.kind === 'help' || config.parts.developers)
        .map((row) => ({
          path: articlePath(row.kind, row.slug),
          date: row.changedAt?.toISOString().slice(0, 10)
        })),
      ...changes.map((change) => ({ path: `/changelog/${change.slug}`, date: change.date }))
    ]),
    'application/xml'
  );
}

export async function feedResponse() {
  if (!config.parts.changelog) return notHere();
  return respond(rss(await getChanges()), 'application/rss+xml');
}

export const llmsResponse = async () => respond(llmsText(await getContents()), 'text/plain');

/** The index never changes under the same `?v=`, so browsers may keep it. */
export async function indexResponse(request: Request) {
  const json = await getIndexJson();
  // Only the version that was asked for may be kept that long.
  const { v } = JSON.parse(json) as { v: string };
  const isVersioned = new URL(request.url).searchParams.get('v') === v;
  return respond(json, 'application/json', isVersioned ? 31_536_000 : 60);
}

/** Answers a form: JSON for our own script, a redirect for a plain browser form. */
async function answerForm(
  request: Request,
  save: (form: FormData, request: Request) => Promise<FormResult>,
  next: (result: FormResult, form: FormData) => string
): Promise<Response> {
  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return Response.json({ ok: false, errors: { form: 'Send the form again.' } }, { status: 400 });
  }
  const result = await save(form, request);
  if (request.headers.get('accept')?.includes('text/html'))
    return new Response(null, { status: 303, headers: { location: next(result, form) } });
  return Response.json(result, { status: result.ok ? 200 : 422 });
}

export const contactResponse = (request: Request) =>
  answerForm(request, saveMessage, (result) =>
    result.ok ? '/contact?sent=true' : `/contact?error=${result.errors.form ? 'limit' : 'fields'}`
  );

export const answerResponse = (request: Request) =>
  answerForm(request, saveAnswer, (_, form) => {
    const back = String(form.get('back') ?? '');
    return /^\/(help|developers)\/[\w-]+$/.test(back) ? `${back}#answered` : '/';
  });
