import { config } from '~/handrail.config';
import type { MediaInfo } from '~/server/public';

const widths = [480, 960, 1600];

/**
 * Prepares a picture in the browser, so a 9 MB photo from a phone never
 * travels: up to 3 WebP widths. SVG goes as it is; the server cleans it.
 */
async function prepare(file: File): Promise<{ files: File[]; width: number; height: number }> {
  if (file.size > config.limits.pictureBytes) throw new Error('Pictures can be up to 10 MB.');
  if (!/^image\/(jpeg|png|webp|svg\+xml)$/.test(file.type))
    throw new Error('Use a JPEG, PNG, WebP, or SVG picture.');
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = url;
    await image.decode().catch(() => {
      throw new Error('This picture couldn’t be read. Try saving it again as a JPEG or PNG.');
    });
    const isSvg = file.type === 'image/svg+xml';
    const width = image.naturalWidth || 1200;
    const height = image.naturalHeight || 800;
    if (isSvg) return { files: [new File([file], `${width}.svg`, { type: file.type })], width, height };
    const sizes = [...widths.filter((size) => size < width), Math.min(width, widths.at(-1)!)];
    const files = await Promise.all(
      [...new Set(sizes)].map(async (size) => {
        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = Math.round((height / width) * size);
        const context = canvas.getContext('2d')!;
        context.imageSmoothingQuality = 'high';
        context.drawImage(image, 0, 0, canvas.width, canvas.height);
        const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, 'image/webp', 0.84));
        if (!blob) throw new Error('This picture couldn’t be resized. Try a smaller one.');
        // Browsers without WebP give a PNG here, which the server also takes.
        return new File([blob], `${size}.${blob.type.split('/')[1]}`, { type: blob.type });
      })
    );
    const top = Math.min(width, widths.at(-1)!);
    return { files, width: top, height: Math.round((height / width) * top) };
  } finally {
    URL.revokeObjectURL(url);
  }
}

export async function uploadPicture(file: File): Promise<{ id: string } & MediaInfo> {
  const { files, width, height } = await prepare(file);
  const form = new FormData();
  form.set('name', file.name);
  form.set('width', String(width));
  form.set('height', String(height));
  for (const item of files) form.append('file', item);
  const response = await fetch('/api/studio/media', { method: 'POST', body: form });
  const result = (await response.json().catch(() => ({}))) as { id: string; error?: string } & MediaInfo;
  if (!response.ok) throw new Error(result.error ?? 'The picture couldn’t be saved. Try again.');
  return result;
}
