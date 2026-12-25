import { useContext, useEffect, useMemo, useRef, useState } from 'react';
import type { BlockOf } from '~/markdown/types';
import { Icon } from '../Icon';
import { Blocks } from './Blocks';
import { AssetContext, FigureView, ratioOf, type PartLink } from './Figure';

/**
 * Steps with their drawing. Pointing at a step lights its parts, and pointing
 * at a part finds its steps. On a phone the drawing stays in view, and the
 * step being read is the one that's lit.
 */
export function Guide({ block }: { block: BlockOf<'steps'> }) {
  const root = useRef<HTMLDivElement>(null);
  const [step, setStep] = useState<number | null>(null);
  const [part, setPart] = useState<number | null>(null);
  const [reading, setReading] = useState<number | null>(null);
  const { figure, items } = block;
  const assets = useContext(AssetContext);

  const activeStep = step ?? (part === null ? reading : null);
  const litParts = useMemo(
    () =>
      new Set(
        part !== null ? [part] : activeStep !== null ? items[activeStep]?.parts : []
      ),
    [part, activeStep, items]
  );
  const isStepOn = (index: number) =>
    Boolean(figure) &&
    (part !== null ? items[index]!.parts.includes(part) : index === activeStep);

  const link: PartLink = {
    lit: litParts,
    onPoint: setPart,
    hrefFor: (n) => {
      const found = items.find((item) => item.parts.includes(n));
      return found ? `#${found.id}` : undefined;
    },
    stepFor: (n) => {
      const at = items.findIndex((item) => item.parts.includes(n));
      return at < 0 ? undefined : at + 1;
    }
  };

  useEffect(() => {
    if (!figure) return;
    const small = window.matchMedia('(max-width: 56rem)');
    let frame = 0;
    const update = () => {
      frame = 0;
      const box = root.current;
      if (!box || !small.matches) return setReading(null);
      const picture = box.querySelector('.figure')!.getBoundingClientRect();
      // The reading line: a little below the drawing.
      const line = picture.bottom + (window.innerHeight - picture.bottom) * 0.3;
      const steps = [...box.querySelectorAll('.step')];
      const at = steps.findLastIndex(
        (item) => item.getBoundingClientRect().top <= line
      );
      const isPast = at === steps.length - 1 && steps[at]!.getBoundingClientRect().bottom < picture.bottom;
      setReading(at < 0 || isPast ? null : at);
    };
    const schedule = () => {
      frame ||= requestAnimationFrame(update);
    };
    schedule();
    window.addEventListener('scroll', schedule, { passive: true });
    window.addEventListener('resize', schedule);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('scroll', schedule);
      window.removeEventListener('resize', schedule);
    };
  }, [figure]);

  return (
    <div
      ref={root}
      className={`guide ${figure ? 'has-figure' : ''}`}
      // Steps use it too, to stop below the drawing on a phone.
      style={figure ? ({ '--ratio': ratioOf(figure, assets) } as React.CSSProperties) : undefined}
    >
      {figure ? <FigureView figure={figure} link={link} isEager /> : null}
      <ol className='steps'>
        {items.map((item, index) => (
          <li
            key={item.id}
            id={item.id}
            className='step'
            data-on={isStepOn(index) || undefined}
            onMouseEnter={() => setStep(index)}
            onMouseLeave={() => setStep(null)}
            onFocus={() => setStep(index)}
            onBlur={() => setStep(null)}
          >
            <span className='balloon' aria-hidden='true'>
              {index + 1}
            </span>
            <div className='step-text'>
              <Blocks blocks={item.blocks} />
            </div>
            <CopyStep id={item.id} number={index + 1} />
          </li>
        ))}
      </ol>
    </div>
  );
}

function CopyStep({ id, number }: { id: string; number: number }) {
  const [isCopied, setIsCopied] = useState(false);
  return (
    <a
      href={`#${id}`}
      className='step-link plain'
      aria-label={isCopied ? 'Link copied' : `Copy a link to step ${number}`}
      data-copied={isCopied || undefined}
      onClick={(event) => {
        if (event.metaKey || event.ctrlKey || event.shiftKey) return;
        event.preventDefault();
        const url = new URL(window.location.href);
        url.hash = id;
        void copyText(url.href).then(() => {
          setIsCopied(true);
          setTimeout(() => setIsCopied(false), 1800);
        });
      }}
    >
      <span aria-live='polite'>{isCopied ? 'Copied' : <Icon name='link' />}</span>
    </a>
  );
}

/** Copies with the clipboard API, or the old way where that's blocked. */
export async function copyText(text: string): Promise<void> {
  try {
    await navigator.clipboard.writeText(text);
  } catch {
    const area = document.createElement('textarea');
    area.value = text;
    area.style.position = 'fixed';
    area.style.opacity = '0';
    document.body.appendChild(area);
    area.select();
    document.execCommand('copy');
    area.remove();
  }
}
