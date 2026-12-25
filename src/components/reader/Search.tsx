import { useNavigate } from '@tanstack/react-router';
import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { config } from '~/handrail.config';
import { loadEngine, markOnArrival, reportSearch } from '~/search/client';
import { markText, type Engine, type SearchHit } from '~/search/engine';
import { Icon } from '../Icon';

export const hitHref = (hit: SearchHit) =>
  `${hit.article.p}${hit.record.i ? `#${hit.record.i}` : ''}`;

function Marked({ text, terms }: { text: string; terms: Set<string> }) {
  return markText(text, terms).map((part, i) =>
    part.hit ? <mark key={i}>{part.v}</mark> : part.v
  );
}

/** Keeps the matched words in view when a line is long. */
function excerpt(text: string, terms: Set<string>, max = 220): string {
  if (text.length <= max) return text;
  const first = markText(text, terms).reduce(
    (state, part) =>
      state.found ? state : part.hit ? { ...state, found: true } : { at: state.at + part.v.length, found: false },
    { at: 0, found: false }
  );
  const from = first.found && first.at > max * 0.6 ? text.lastIndexOf(' ', first.at - 60) + 1 : 0;
  const end = from + max >= text.length ? text.length : text.lastIndexOf(' ', from + max);
  return `${from ? '… ' : ''}${text.slice(from, end)}${end < text.length ? ' …' : ''}`;
}

/** 1 result: where it is, and the exact step, row, or paragraph that answers. */
export function HitBody({ hit, terms }: { hit: SearchHit; terms: Set<string> }) {
  const { record, article } = hit;
  const cells = record.k === 'r' ? record.t.split('\t') : [];
  // "Amber, slow blink light" helps the search; the column already says "Light".
  if (record.i.startsWith('light-')) cells[0] = cells[0]!.replace(/ light$/, '');
  const heads = record.c?.split('\t') ?? [];
  return (
    <>
      <span className='hit-path'>
        <strong>
          <Marked text={article.t} terms={terms} />
        </strong>
        {record.h ? (
          <span>
            <Marked text={record.h} terms={terms} />
          </span>
        ) : (
          <span>{article.s}</span>
        )}
      </span>
      {record.k === 's' ? (
        <span className='hit-line hit-step'>
          <span className='balloon'>{record.n}</span>
          <span>
            <Marked text={excerpt(record.t, terms)} terms={terms} />
          </span>
        </span>
      ) : record.k === 'r' ? (
        <span className='hit-row'>
          {cells.map((cell, i) =>
            cell ? (
              <span key={i}>
                {heads[i] ? <small>{heads[i]}</small> : null}
                <Marked text={cell} terms={terms} />
              </span>
            ) : null
          )}
        </span>
      ) : record.k === 'h' ? null : (
        <span className={`hit-line block ${record.k === 'c' ? 'font-mono text-sm' : ''}`}>
          <Marked text={excerpt(record.t, terms)} terms={terms} />
        </span>
      )}
    </>
  );
}

/**
 * The search field with its answers. Without JavaScript it's a form that opens
 * the results page.
 */
export function Search({
  indexVersion,
  placeholder = 'Search',
  isHeader,
  isOpen: isOverlayOpen,
  onClose,
  initial = ''
}: {
  indexVersion: string;
  placeholder?: string;
  isHeader?: boolean;
  isOpen?: boolean;
  onClose?: () => void;
  initial?: string;
}) {
  const id = useId();
  const navigate = useNavigate();
  const root = useRef<HTMLFormElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState(initial);
  const [engine, setEngine] = useState<Engine | null>(null);
  const [hasFailed, setHasFailed] = useState(false);
  const [isFocused, setIsFocused] = useState(false);
  const [active, setActive] = useState(0);
  const counted = useRef('');

  const found = engine && query.trim() ? engine.search(query, 7) : null;
  const isShown = isFocused && query.trim().length > 0;

  const load = useCallback(() => {
    setHasFailed(false);
    loadEngine(indexVersion).then(setEngine, () => setHasFailed(true));
  }, [indexVersion]);
  // The index waits until the page is ready, or until someone needs it.
  useEffect(() => {
    if ('requestIdleCallback' in window) {
      const handle = requestIdleCallback(load, { timeout: 3000 });
      return () => cancelIdleCallback(handle);
    }
    const timer = setTimeout(load, 1200);
    return () => clearTimeout(timer);
  }, [load]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement;
      if (
        event.key !== '/' ||
        event.metaKey ||
        event.ctrlKey ||
        target.closest('input, textarea, select, [contenteditable]')
      )
        return;
      event.preventDefault();
      input.current?.focus();
      input.current?.select();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
  useEffect(() => {
    if (isOverlayOpen) input.current?.focus();
  }, [isOverlayOpen]);

  const count = () => {
    const text = query.trim();
    if (!found || text.length < 2 || counted.current === text) return;
    counted.current = text;
    reportSearch({ query: text, results: found.hits.length });
  };
  // Someone who stops typing has finished asking.
  useEffect(() => {
    if (!isFocused || query.trim().length < 3) return;
    const timer = setTimeout(count, 2500);
    return () => clearTimeout(timer);
  });

  const close = () => {
    count();
    setIsFocused(false);
    onClose?.();
  };
  const open = (hit: SearchHit) => {
    const text = query.trim();
    reportSearch({
      query: text,
      results: found?.hits.length ?? 0,
      opened: hitHref(hit),
      counted: counted.current === text
    });
    counted.current = text;
    markOnArrival(found?.terms ?? new Set());
    input.current?.blur();
    setIsFocused(false);
    onClose?.();
    void navigate({
      to: hit.article.p as '/',
      hash: hit.record.i || undefined
    });
  };

  const onKeyDown = (event: React.KeyboardEvent) => {
    if (event.nativeEvent.isComposing) return;
    const hits = found?.hits ?? [];
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      if (!hits.length) return;
      event.preventDefault();
      const next = (active + (event.key === 'ArrowDown' ? 1 : -1) + hits.length) % hits.length;
      setActive(next);
      document.getElementById(`${id}-${next}`)?.scrollIntoView({ block: 'nearest' });
    } else if (event.key === 'Enter' && hits[active]) {
      event.preventDefault();
      open(hits[active]);
    } else if (event.key === 'Escape') {
      event.preventDefault();
      if (query && !onClose) setQuery('');
      else {
        input.current?.blur();
        close();
      }
    }
  };

  return (
    <form
      ref={root}
      action='/search'
      role='search'
      onSubmit={() => {
        // The results page counts this search.
        counted.current = query.trim();
      }}
      className={`search ${isHeader ? 'header-search' : 'home-search'}`}
      data-open={isOverlayOpen || undefined}
      onFocus={() => setIsFocused(true)}
      onBlur={(event) => {
        if (!root.current?.contains(event.relatedTarget)) {
          count();
          setIsFocused(false);
        }
      }}
    >
      <div className='search-field'>
        <Icon name='search' />
        <input
          ref={input}
          type='search'
          name='q'
          aria-label={`Search ${config.product} help`}
          placeholder={placeholder}
          autoComplete='off'
          autoCorrect='off'
          spellCheck={false}
          enterKeyHint='search'
          role='combobox'
          aria-expanded={isShown}
          aria-controls={`${id}-list`}
          aria-autocomplete='list'
          aria-activedescendant={isShown && found?.hits.length ? `${id}-${active}` : undefined}
          value={query}
          onChange={(event) => {
            setQuery(event.target.value);
            setActive(0);
            if (!engine) load();
          }}
          onKeyDown={onKeyDown}
        />
        <kbd aria-hidden='true'>/</kbd>
        {isOverlayOpen ? (
          <button
            type='button'
            className='icon-button'
            aria-label='Close search'
            onClick={close}
          >
            <Icon name='close' />
          </button>
        ) : null}
      </div>
      {isShown || isOverlayOpen ? (
        <div className='search-panel' onMouseDown={(event) => event.preventDefault()}>
          {!query.trim() ? (
            <p className='search-note text-muted-foreground'>
              Type what you see or want to do, such as “slow water”.
            </p>
          ) : hasFailed ? (
            <p className='search-note'>
              Search didn’t load.{' '}
              <button type='button' className='link' onClick={load}>
                Try again
              </button>{' '}
              or press Enter to open the results page.
            </p>
          ) : !found ? (
            <p className='search-note text-muted-foreground'>Loading answers…</p>
          ) : found.hits.length ? (
            <>
              <div role='listbox' id={`${id}-list`} aria-label='Answers'>
                {found.hits.map((hit, i) => (
                  <a
                    key={hit.article.p}
                    id={`${id}-${i}`}
                    role='option'
                    aria-selected={i === active}
                    tabIndex={-1}
                    className='hit'
                    href={hitHref(hit)}
                    onMouseMove={() => setActive(i)}
                    onClick={(event) => {
                      if (event.metaKey || event.ctrlKey || event.shiftKey) return;
                      event.preventDefault();
                      open(hit);
                    }}
                  >
                    <HitBody hit={hit} terms={found.terms} />
                  </a>
                ))}
              </div>
              <p className='search-foot'>
                <span>Enter opens the marked line</span>
                <span>
                  {found.hits.length} {found.hits.length === 1 ? 'answer' : 'answers'}
                </span>
              </p>
            </>
          ) : (
            <Nothing query={query.trim()} />
          )}
        </div>
      ) : null}
    </form>
  );
}

/** What to do when a search finds nothing. */
export function Nothing({ query }: { query: string }) {
  return (
    <div className='search-note' role='status'>
      <p className='font-semibold'>Nothing here answers “{query}”.</p>
      <p className='mt-1 text-muted-foreground'>
        Try fewer words, or the name of a part.
        {config.parts.contact ? (
          <>
            {' '}
            You can also{' '}
            <a className='link' href={`/contact?q=${encodeURIComponent(query)}`}>
              ask a person
            </a>
            . We answer within {config.support.reply}.
          </>
        ) : null}
      </p>
    </div>
  );
}
