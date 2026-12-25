import { Link } from '@tanstack/react-router';
import { useEffect, useState } from 'react';
import { plain } from '~/markdown/inline';
import type { Block } from '~/markdown/types';
import type { ContentsSection } from '~/server/public';

export type PageHeading = { id: string; text: string };

export const headingsOf = (blocks: Block[]): PageHeading[] =>
  blocks.flatMap((block) =>
    block.type === 'heading' && block.level === 2
      ? [{ id: block.id, text: plain(block.c) }]
      : []
  );

/** The heading the reader is under. */
export function useCurrentHeading(headings: PageHeading[]): string | null {
  const [current, setCurrent] = useState<string | null>(null);
  useEffect(() => {
    let frame = 0;
    const update = () => {
      frame = 0;
      const isAtEnd =
        window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 4;
      let found: string | null = null;
      for (const heading of headings) {
        const top = document.getElementById(heading.id)?.getBoundingClientRect().top;
        if (top !== undefined && (top < window.innerHeight * 0.3 || (isAtEnd && top < window.innerHeight)))
          found = heading.id;
      }
      setCurrent(found);
    };
    const schedule = () => {
      frame ||= requestAnimationFrame(update);
    };
    schedule();
    window.addEventListener('scroll', schedule, { passive: true });
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('scroll', schedule);
    };
  }, [headings]);
  return current;
}

export function OnThisPage({
  headings,
  current,
  onPick
}: {
  headings: PageHeading[];
  current: string | null;
  onPick?: () => void;
}) {
  return (
    <ul className='on-page' aria-label='On this page'>
      {headings.map((heading) => (
        <li key={heading.id}>
          <a
            href={`#${heading.id}`}
            aria-current={current === heading.id ? 'location' : undefined}
            onClick={onPick}
          >
            {heading.text}
          </a>
        </li>
      ))}
    </ul>
  );
}

/** The contents beside an article. The open article lists its own headings. */
export function Rail({
  contents,
  sectionId,
  slug,
  headings
}: {
  contents: ContentsSection[];
  sectionId: string;
  slug: string;
  headings: PageHeading[];
}) {
  const current = useCurrentHeading(headings);
  const kind = contents.find((section) => section.id === sectionId)?.kind ?? 'help';
  const [opened, setOpened] = useState<Record<string, boolean>>({});
  return (
    <nav className='rail' aria-label='Contents'>
      {contents
        .filter((section) => section.kind === kind)
        .map((section, i) => {
          const isOpen = opened[section.id] ?? section.id === sectionId;
          return (
            <div key={section.id} className='rail-section'>
              <button
                type='button'
                aria-expanded={isOpen}
                onClick={() => setOpened((state) => ({ ...state, [section.id]: !isOpen }))}
              >
                {kind === 'help' ? <span className='num'>{i + 1}</span> : null}
                {section.title}
              </button>
              {isOpen ? (
                <ul className='rail-list'>
                  {section.articles.map((article) => {
                    const isHere = article.slug === slug;
                    return (
                      <li key={article.slug}>
                        <Link
                          to={article.path as '/'}
                          aria-current={isHere ? 'page' : undefined}
                        >
                          {article.title}
                        </Link>
                        {isHere && headings.length > 1 ? (
                          <OnThisPage headings={headings} current={current} />
                        ) : null}
                      </li>
                    );
                  })}
                </ul>
              ) : null}
            </div>
          );
        })}
    </nav>
  );
}
