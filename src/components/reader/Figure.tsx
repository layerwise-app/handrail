import { createContext, useContext, useEffect, useRef, useState } from 'react';
import { photos } from '~/content/photos';
import type { Callout, Figure as FigureBlock } from '~/markdown/types';
import type { Assets } from '~/server/public';
import { Icon } from '../Icon';

export const AssetContext = createContext<Assets & { mediaQuery?: string }>({
  drawings: {},
  media: {}
});

export type PartLink = {
  /** Numbers that are lit now. */
  lit: ReadonlySet<number>;
  onPoint?: (n: number | null) => void;
  /** Where a number leads: its step, or its line in the list. */
  hrefFor: (n: number) => string | undefined;
  /** The step a part belongs to. Its balloon then shows the step's number. */
  stepFor?: (n: number) => number | undefined;
};

/** The picture alone, with its numbered balloons and leader lines. */
export function Picture({
  figure,
  link,
  sizes = '(max-width: 56rem) 100vw, 42rem',
  isEager
}: {
  figure: FigureBlock;
  link?: PartLink;
  sizes?: string;
  isEager?: boolean;
}) {
  const assets = useContext(AssetContext);
  const svg = useRef<SVGSVGElement>(null);
  const [scheme, name = ''] = figure.src.split(':');
  const drawing = scheme === 'drawing' ? assets.drawings[name] : undefined;
  const photo = scheme === 'photo' ? photos[name] : undefined;
  const media = scheme === 'media' ? assets.media[name] : undefined;

  const spots = figure.callouts.flatMap((callout) => {
    const found = placeOf(callout, drawing);
    const shown = link?.stepFor ? link.stepFor(callout.n) : callout.n;
    return found && shown ? [{ callout, shown, ...found }] : [];
  });
  const lit = link?.lit;

  // The drawing is plain markup, so its parts are lit by hand.
  useEffect(() => {
    const names = new Set(
      figure.callouts.flatMap((callout) =>
        callout.part && lit?.has(callout.n) ? [callout.part] : []
      )
    );
    for (const part of svg.current?.querySelectorAll('[data-part]') ?? [])
      part.toggleAttribute('data-on', names.has(part.getAttribute('data-part')!));
  }, [lit, figure.callouts, drawing]);

  const ratio = ratioOf(figure, assets);

  return (
    <div
      className='figure-fit relative'
      style={{ '--ratio': ratio } as React.CSSProperties}
    >
      {drawing ? (
        <svg
          ref={svg}
          viewBox={`0 0 ${drawing.width} ${drawing.height}`}
          width={drawing.width}
          height={drawing.height}
          className='drawing block h-auto w-full'
          role='img'
          aria-label={figure.alt}
        >
          <g dangerouslySetInnerHTML={{ __html: drawing.svg }} />
          {spots.map(({ callout, at, pin }) =>
            pin ? (
              <g key={callout.n}>
                <line
                  className='leader'
                  data-on={lit?.has(callout.n) || undefined}
                  x1={at[0]}
                  y1={at[1]}
                  x2={pin[0]}
                  y2={pin[1]}
                />
                <circle className='leader-dot' cx={at[0]} cy={at[1]} r='4' />
              </g>
            ) : null
          )}
        </svg>
      ) : photo ? (
        <img
          src={`/photos/${name}-${photo.sizes.at(-1)}.webp`}
          srcSet={photo.sizes
            .map((size) => `/photos/${name}-${size}.webp ${size}w`)
            .join(', ')}
          sizes={sizes}
          width={photo.width}
          height={photo.height}
          alt={figure.alt}
          loading={isEager ? undefined : 'lazy'}
          decoding='async'
          className='block h-auto w-full'
        />
      ) : media ? (
        <img
          src={`/media/${name}/${media.sizes.at(-1)}${assets.mediaQuery ?? ''}`}
          srcSet={media.sizes
            .map((size) => `/media/${name}/${size}${assets.mediaQuery ?? ''} ${size}w`)
            .join(', ')}
          sizes={sizes}
          width={media.width}
          height={media.height}
          alt={figure.alt}
          loading='lazy'
          decoding='async'
          className='block h-auto w-full'
        />
      ) : (
        <p className='p-8 text-center text-muted-foreground'>
          This picture isn’t available. {figure.alt}
        </p>
      )}
      {spots.map(({ callout, shown, at, pin }) => {
        const [x, y] = pin ?? at;
        const style = drawing
          ? {
              left: `${(x / drawing.width) * 100}%`,
              top: `${(y / drawing.height) * 100}%`
            }
          : { left: `${x}%`, top: `${y}%` };
        const href = link?.hrefFor(callout.n);
        const shared = {
          className: 'balloon pin',
          style,
          'data-on': lit?.has(callout.n) || undefined,
          onMouseEnter: () => link?.onPoint?.(callout.n),
          onMouseLeave: () => link?.onPoint?.(null),
          onFocus: () => link?.onPoint?.(callout.n),
          onBlur: () => link?.onPoint?.(null)
        };
        return href ? (
          <a
            key={callout.n}
            {...shared}
            href={href}
            aria-label={
              link?.stepFor
                ? `${callout.label}: go to step ${shown}`
                : `${shown}: ${callout.label}`
            }
          >
            {shown}
          </a>
        ) : (
          <span key={callout.n} {...shared} title={callout.label}>
            {shown}
          </span>
        );
      })}
    </div>
  );
}

function placeOf(
  callout: Callout,
  drawing?: { width: number; height: number; parts: Record<string, { at: [number, number]; pin: [number, number] }> }
): { at: [number, number]; pin?: [number, number] } | null {
  if (callout.part) return drawing?.parts[callout.part] ?? null;
  if (!callout.at) return null;
  // On a drawing, a free-hand callout is in percent like on any picture.
  return drawing
    ? {
        at: [
          (callout.at[0] / 100) * drawing.width,
          (callout.at[1] / 100) * drawing.height
        ]
      }
    : { at: callout.at };
}

export function FigureView({
  figure,
  link,
  isEager
}: {
  figure: FigureBlock;
  link?: PartLink;
  isEager?: boolean;
}) {
  const assets = useContext(AssetContext);
  const dialog = useRef<HTMLDialogElement>(null);
  const [isOpen, setIsOpen] = useState(false);
  const [pointed, setPointed] = useState<number | null>(null);
  const own: PartLink = {
    lit: new Set(pointed === null ? [] : [pointed]),
    onPoint: setPointed,
    hrefFor: () => undefined,
    stepFor: link?.stepFor
  };
  const numberOf = (n: number) => (link?.stepFor ? link.stepFor(n) : n);
  const isDrawing = figure.src.startsWith('drawing:');
  useEffect(() => {
    if (isOpen) dialog.current?.showModal();
  }, [isOpen]);

  return (
    <figure
      id={figure.id}
      className={`figure ${isDrawing ? '' : 'figure-photo'}`}
    >
      <div className='figure-box'>
        <Picture figure={figure} link={link ?? own} isEager={isEager} />
      </div>
      {/* Under the picture, so it never covers a part or a number. */}
      <div className='figure-foot'>
        {figure.caption ? <figcaption>{figure.caption}</figcaption> : null}
        <button type='button' className='figure-zoom' onClick={() => setIsOpen(true)}>
          <Icon name='zoom' /> Enlarge
          <span className='sr-only'> the picture</span>
        </button>
      </div>
      {!link && figure.callouts.length ? (
        <ol className='part-list'>
          {figure.callouts.map((callout) => (
            <li
              key={callout.n}
              data-on={pointed === callout.n || undefined}
              onMouseEnter={() => setPointed(callout.n)}
              onMouseLeave={() => setPointed(null)}
            >
              <span className='balloon'>{callout.n}</span>
              <span>{callout.label}</span>
            </li>
          ))}
        </ol>
      ) : null}
      {isOpen ? (
        <dialog
          ref={dialog}
          className='dialog'
          aria-label={figure.alt}
          onClose={() => setIsOpen(false)}
          onClick={(event) => {
            if (event.target === event.currentTarget) event.currentTarget.close();
          }}
        >
          <div className='dialog-head'>
            <p>{figure.caption ?? figure.alt}</p>
            <button
              type='button'
              className='icon-button'
              aria-label='Close'
              onClick={() => dialog.current?.close()}
            >
              <Icon name='close' />
            </button>
          </div>
          <div
            className='mx-auto'
            style={{ maxWidth: `calc((100dvh - 13rem) * ${ratioOf(figure, assets)})` }}
          >
            <Picture figure={figure} link={own} sizes='70rem' isEager />
          </div>
          {figure.callouts.length ? (
            <ol className='part-list'>
              {figure.callouts.filter((callout) => numberOf(callout.n)).map((callout) => (
                <li key={callout.n} data-on={pointed === callout.n || undefined}>
                  <span className='balloon'>{numberOf(callout.n)}</span>
                  <span>{callout.label}</span>
                </li>
              ))}
            </ol>
          ) : null}
        </dialog>
      ) : null}
    </figure>
  );
}

/** Width over height, known before the picture loads. */
export function ratioOf(figure: FigureBlock, { drawings, media }: Assets): number {
  const [scheme, name = ''] = figure.src.split(':');
  const size =
    scheme === 'drawing' ? drawings[name] : scheme === 'photo' ? photos[name] : media[name];
  return size ? size.width / size.height : 1.5;
}
