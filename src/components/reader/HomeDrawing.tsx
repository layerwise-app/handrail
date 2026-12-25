import { useState } from 'react';
import { homeDrawing } from '~/content/home';
import type { Assets, ContentsSection } from '~/server/public';
import { AssetContext, Picture } from './Figure';
import { SmartLink } from './Inline';

/** The whole kit in 1 drawing. Every part leads to its article. */
export function HomeDrawing({
  assets,
  contents
}: {
  assets: Assets;
  contents: ContentsSection[];
}) {
  const [part, setPart] = useState<number | null>(null);
  const published = new Set(
    contents.flatMap((section) => section.articles.map((article) => article.path))
  );
  const parts = homeDrawing.parts
    .filter((item) => published.has(item.path))
    .map((item, i) => ({ ...item, n: i + 1 }));
  if (!parts.length || !assets.drawings[homeDrawing.drawing]) return null;
  return (
    <section className='home-drawing' aria-label='Find it by part'>
      <AssetContext value={assets}>
        <Picture
          figure={{
            type: 'figure',
            id: 'kit',
            src: `drawing:${homeDrawing.drawing}`,
            alt: homeDrawing.alt,
            callouts: parts.map(({ n, label, part: name }) => ({ n, label, part: name }))
          }}
          link={{
            lit: new Set(part === null ? [] : [part]),
            onPoint: setPart,
            hrefFor: (n) => parts[n - 1]?.path
          }}
        />
      </AssetContext>
      <ol>
        {parts.map((item) => (
          <li
            key={item.path}
            data-on={part === item.n || undefined}
            onMouseEnter={() => setPart(item.n)}
            onMouseLeave={() => setPart(null)}
          >
            <SmartLink
              href={item.path}
              onFocus={() => setPart(item.n)}
              onBlur={() => setPart(null)}
            >
              <span className='balloon' aria-hidden='true'>
                {item.n}
              </span>
              <span>
                <strong>{item.label}</strong> {item.does}
              </span>
            </SmartLink>
          </li>
        ))}
      </ol>
    </section>
  );
}
