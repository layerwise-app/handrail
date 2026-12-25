import { env } from 'cloudflare:workers';
import { and, eq, sql } from 'drizzle-orm';
import { db } from '~/db';
import { article, change, media, version } from '~/db/schema';
import { config } from '~/handrail.config';
import { getStorageErrorCode } from '~/lib/storage';
import { InputError } from '~/studio/input';
import type { Actor } from '~/studio/types';
import { cleanSvg } from './svg';

const extensions: Record<string, string> = {
  'image/webp': 'webp',
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/svg+xml': 'svg'
};

/** Reads the type from the bytes themselves, whatever the browser called it. */
export function sniffType(bytes: Uint8Array): string | null {
  const head = [...bytes.subarray(0, 12)];
  const ascii = String.fromCharCode(...head);
  if (head[0] === 0xff && head[1] === 0xd8 && head[2] === 0xff) return 'image/jpeg';
  if (ascii.startsWith('\x89PNG\r\n\x1a\n')) return 'image/png';
  if (ascii.startsWith('RIFF') && ascii.slice(8, 12) === 'WEBP') return 'image/webp';
  if (/<svg[\s>]/i.test(new TextDecoder().decode(bytes.subarray(0, 4096))))
    return 'image/svg+xml';
  return null;
}

/**
 * Saves an upload. The browser sends the picture already resized, 1 file per
 * width. Files stay private in Storage; /media decides who may see them.
 */
export async function saveUpload(form: FormData, actor: Actor) {
  const files = form.getAll('file').filter((file): file is File => file instanceof File);
  const name = String(form.get('name') ?? 'Picture').slice(0, 120);
  const width = Number(form.get('width'));
  const height = Number(form.get('height'));
  if (!files.length || files.length > 4) throw new InputError('Choose 1 picture.');
  if (!(width > 0 && height > 0 && width <= 20_000 && height <= 20_000))
    throw new InputError('This picture has no size.');
  const total = files.reduce((sum, file) => sum + file.size, 0);
  if (files.some((file) => file.size > config.limits.pictureBytes) || total > 2 * config.limits.pictureBytes)
    throw new InputError('Pictures can be up to 10 MB.');

  const id = crypto.randomUUID();
  const sizes: number[] = [];
  let type = '';
  const saved: string[] = [];
  try {
    for (const file of files) {
      let bytes = new Uint8Array(await file.arrayBuffer());
      const kind = sniffType(bytes);
      if (!kind) throw new InputError('Use a JPEG, PNG, WebP, or SVG picture.');
      if (type && kind !== type) throw new InputError('Send 1 kind of picture at a time.');
      type = kind;
      if (kind === 'image/svg+xml') {
        const clean = cleanSvg(new TextDecoder().decode(bytes));
        if (!clean) throw new InputError('This SVG has nothing to show.');
        bytes = new TextEncoder().encode(clean);
      }
      const size = Math.round(Number(/^(\d+)/.exec(file.name)?.[1])) || Math.round(width);
      const key = `media/${id}/${size}.${extensions[kind]}`;
      await env.STORAGE.put(key, bytes, { contentType: kind });
      saved.push(key);
      sizes.push(size);
    }
  } catch (error) {
    if (saved.length) await env.STORAGE.delete(saved).catch(() => {});
    if (error instanceof InputError) throw error;
    const code = getStorageErrorCode(error);
    if (code === 'StorageQuotaExceeded')
      throw new InputError('Storage is full. Delete some files and try again.');
    if (code === 'FileTooLarge') throw new InputError('Pictures can be up to 10 MB.');
    if (code === 'BlockedContent') throw new InputError('Storage didn’t accept this picture.');
    console.error('[media]', error);
    throw new InputError('The picture couldn’t be saved. Try again.');
  }
  sizes.sort((a, b) => a - b);
  await db.insert(media).values({
    id,
    name,
    type,
    width: Math.round(width),
    height: Math.round(height),
    bytes: total,
    sizes,
    createdBy: actor.id
  });
  return { id, name, type, width: Math.round(width), height: Math.round(height), sizes };
}

/** Whether anything readers can open right now shows this picture. */
export async function isPublicMedia(id: string): Promise<boolean> {
  const [[inArticle], [inChange]] = await Promise.all([
    db
      .select({ id: article.id })
      .from(article)
      .innerJoin(version, eq(article.publishedVersionId, version.id))
      .where(sql`instr(${version.body}, ${`media:${id}`}) > 0`)
      .limit(1),
    db
      .select({ id: change.id })
      .from(change)
      .where(
        and(
          eq(change.status, 'published'),
          sql`instr(${change.body}, ${`media:${id}`}) > 0`
        )
      )
      .limit(1)
  ]);
  return Boolean(inArticle ?? inChange);
}

/** Whether a preview link's draft shows this picture. */
async function isPreviewed(id: string, token: string): Promise<boolean> {
  if (!/^[0-9a-f]{32}$/.test(token)) return false;
  const [row] = await db
    .select({ id: article.id })
    .from(article)
    .where(
      and(
        eq(article.previewToken, token),
        sql`instr(${article.body}, ${`media:${id}`}) > 0`
      )
    );
  return Boolean(row);
}

/** /media/id/width: the picture, if this person may see it. */
export async function serveMedia(
  path: string,
  request: Request,
  getActor: () => Promise<Actor | null>
): Promise<Response> {
  const missing = new Response('Not found', {
    status: 404,
    headers: { 'cache-control': 'no-store' }
  });
  const match = /^([0-9a-f-]{36})\/(\d+)$/.exec(path);
  if (!match) return missing;
  const [, id, size] = match;
  const [row] = await db.select().from(media).where(eq(media.id, id!));
  if (!row) return missing;
  const isPublic = await isPublicMedia(row.id);
  if (!isPublic) {
    const token = new URL(request.url).searchParams.get('preview') ?? '';
    if (!(await isPreviewed(row.id, token)) && !(await getActor())) return missing;
  }
  const width = row.sizes.find((item) => item >= Number(size)) ?? row.sizes.at(-1)!;
  const object = await env.STORAGE.get(
    `media/${row.id}/${width}.${extensions[row.type]}`
  );
  if (!object) return missing;
  return new Response(object.body, {
    headers: {
      'content-type': row.type,
      'cache-control': isPublic ? 'public, max-age=300' : 'private, no-store',
      'content-security-policy': "default-src 'none'; style-src 'unsafe-inline'; sandbox",
      'x-content-type-options': 'nosniff'
    }
  });
}
