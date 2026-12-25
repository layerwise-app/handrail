import { useNavigate } from '@tanstack/react-router';
import { useEffect, useRef, useState } from 'react';
import { ago } from '~/lib/dates';
import type { TreeArticle, TreeSection } from '~/studio/types';
import { Icon } from '../Icon';
import { Dialog, useChange, useOp, useStudio, Waiting } from './context';
import { StudioLink } from './StudioLink';

type Place = { sectionId: string; index: number };
type Held = { id: string; title: string; from: Place; to: Place; by: 'pointer' | 'keyboard' };

const statusNames = { draft: 'Draft', published: 'Published', changed: 'Changes not published' };

/** The order with 1 article moved. `index` counts places without the article itself. */
function moved(sections: TreeSection[], id: string, to: Place): TreeSection[] {
  const article = sections.flatMap((section) => section.articles).find((item) => item.id === id);
  if (!article) return sections;
  return sections.map((section) => {
    const articles = section.articles.filter((item) => item.id !== id);
    if (section.id === to.sectionId) articles.splice(to.index, 0, article);
    return { ...section, articles };
  });
}

export function TreeScreen() {
  const tree = useOp('tree');
  const { run } = useChange();
  const { base } = useStudio();
  const navigate = useNavigate();
  const [held, setHeld] = useState<Held | null>(null);
  const heldRef = useRef<Held | null>(null);
  heldRef.current = held;
  const [order, setOrder] = useState<TreeSection[] | null>(null);
  const [said, setSaid] = useState('');
  const [editing, setEditing] = useState<TreeSection | 'new' | null>(null);
  const root = useRef<HTMLDivElement>(null);
  const pointer = useRef(0);

  // The server's order replaces the local one once it arrives.
  useEffect(() => setOrder(null), [tree.data]);

  const hold = (next: Held | null) => {
    heldRef.current = next;
    setHeld(next);
  };

  const isDragging = held?.by === 'pointer';
  useEffect(() => {
    if (!isDragging) return;
    let frame = 0;
    // Near an edge the page scrolls, so a long list can be crossed in 1 drag.
    const scroll = () => {
      const y = pointer.current;
      const by = y < 90 ? -(90 - y) / 6 : y > window.innerHeight - 70 ? (y - window.innerHeight + 70) / 6 : 0;
      if (by) {
        window.scrollBy(0, by);
        aim(y);
      }
      frame = requestAnimationFrame(scroll);
    };
    frame = requestAnimationFrame(scroll);
    return () => cancelAnimationFrame(frame);
  }, [isDragging]);

  if (!tree.data) return <Waiting query={tree} rows={12} />;
  const sections = order ?? tree.data;
  const shown = held?.by === 'keyboard' ? moved(sections, held.id, held.to) : sections;

  /** Finds the gap between rows closest to the pointer. */
  function aim(y: number) {
    const current = heldRef.current;
    if (!current) return;
    let best: { distance: number; place: Place } | null = null;
    for (const list of root.current!.querySelectorAll<HTMLElement>('[data-section]')) {
      const rows = [...list.querySelectorAll<HTMLElement>('[data-row]')].filter(
        (row) => row.dataset.row !== current.id
      );
      const box = list.getBoundingClientRect();
      const edges = rows.length
        ? [rows[0]!.getBoundingClientRect().top, ...rows.map((row) => row.getBoundingClientRect().bottom)]
        : [box.top + 20];
      edges.forEach((edge, index) => {
        const distance = Math.abs(edge - y);
        if (!best || distance < best.distance)
          best = { distance, place: { sectionId: list.dataset.section!, index } };
      });
    }
    if (best) hold({ ...current, to: (best as { place: Place }).place });
  }

  const drop = async () => {
    const current = heldRef.current;
    hold(null);
    if (!current) return;
    const { id, title, from, to } = current;
    if (from.sectionId === to.sectionId && from.index === to.index) return setSaid(`${title} stays where it was.`);
    setOrder(moved(sections, id, to));
    const home = sections.find((section) => section.id === to.sectionId)!;
    const result = await run('moveArticle', { id, ...to });
    if (result.ok) setSaid(`${title} moved to place ${to.index + 1} in ${home.title}.`);
    else setOrder(null);
  };

  const onKey = (event: React.KeyboardEvent, article: TreeArticle, from: Place) => {
    const current = heldRef.current;
    const isMine = current?.id === article.id;
    if (event.key === ' ' || event.key === 'Enter') {
      event.preventDefault();
      if (isMine) return void drop();
      hold({ id: article.id, title: article.title, from, to: from, by: 'keyboard' });
      return setSaid(`Holding ${article.title}. Move it with the arrow keys, then press Space to drop it, or Escape to cancel.`);
    }
    if (!isMine) return;
    if (event.key === 'Escape') {
      event.preventDefault();
      hold(null);
      return setSaid(`Canceled. ${article.title} is back where it was.`);
    }
    const by = event.key === 'ArrowDown' ? 1 : event.key === 'ArrowUp' ? -1 : 0;
    if (!by) return;
    event.preventDefault();
    const at = sections.findIndex((section) => section.id === current.to.sectionId);
    const count = sections[at]!.articles.filter((item) => item.id !== article.id).length;
    let to = { ...current.to, index: current.to.index + by };
    if (to.index > count || to.index < 0) {
      const next = sections[at + by];
      if (!next) return;
      const size = next.articles.filter((item) => item.id !== article.id).length;
      to = { sectionId: next.id, index: by > 0 ? 0 : size };
    }
    hold({ ...current, to });
    setSaid(`Place ${to.index + 1} in ${sections.find((section) => section.id === to.sectionId)!.title}.`);
  };

  const addArticle = async (sectionId: string) => {
    const result = await run('createArticle', { sectionId, title: '' });
    if (result.ok) await navigate({ to: `${base}/articles/${result.value.id}` as '/dashboard' });
  };

  const all = sections.flatMap((section) => section.articles);
  const drafts = all.filter((article) => article.status === 'draft').length;
  const changed = all.filter((article) => article.status === 'changed').length;
  return (
    <div ref={root}>
      <header className='st-head'>
        <div>
          <h1>Articles</h1>
          <p>
            {all.length} {all.length === 1 ? 'article' : 'articles'}
            {drafts ? `, ${drafts} not published yet` : ''}
            {changed ? `, ${changed} with changes to publish` : ''}. Views are from the last 30 days.
          </p>
        </div>
        <button type='button' className='button' onClick={() => setEditing('new')}>
          Add a section
        </button>
      </header>
      <p className='sr-only' aria-live='assertive'>
        {said}
      </p>
      {shown.map((section, i) => (
        <section key={section.id} className='st-section'>
          <div className='st-section-head'>
            <h2>{section.title}</h2>
            <span className='ed-tools'>
              <button
                type='button'
                aria-label={`Move ${section.title} up`}
                disabled={i === 0}
                onClick={() => void run('moveSection', { id: section.id, index: i - 1 })}
              >
                <Icon name='up' />
              </button>
              <button
                type='button'
                aria-label={`Move ${section.title} down`}
                disabled={i === shown.length - 1}
                onClick={() => void run('moveSection', { id: section.id, index: i + 1 })}
              >
                <Icon name='down' />
              </button>
              <button type='button' onClick={() => setEditing(section)}>
                Rename
              </button>
              <button type='button' onClick={() => void addArticle(section.id)}>
                Add an article
              </button>
            </span>
          </div>
          <div className='st-row st-row-head' aria-hidden='true'>
            <span />
            <span>Title</span>
            <span>Status</span>
            <span>Changed</span>
            <span className='num'>Views</span>
            <span className='num'>Helpful</span>
          </div>
          <ul data-section={section.id} className='st-list'>
            {section.articles.map((article, index) => {
              const votes = article.yes + article.no;
              const from = { sectionId: section.id, index };
              const others = section.articles.filter((item) => item.id !== held?.id);
              const isTarget = isDragging && held.to.sectionId === section.id;
              const lineBefore = isTarget && others[held.to.index]?.id === article.id;
              const lineAfter = isTarget && held.to.index === others.length && others.at(-1)?.id === article.id;
              return (
                <li
                  key={article.id}
                  data-row={article.id}
                  className='st-row'
                  data-held={held?.id === article.id || undefined}
                  data-line={lineBefore ? 'before' : lineAfter ? 'after' : undefined}
                >
                  <button
                    type='button'
                    className='st-handle'
                    aria-label={`Move ${article.title}`}
                    aria-pressed={held?.id === article.id}
                    title='Drag, or press Space and use the arrow keys'
                    onKeyDown={(event) => onKey(event, article, held?.id === article.id ? held.from : from)}
                    onBlur={() => heldRef.current?.by === 'keyboard' && !heldRef.current.title && hold(null)}
                    onPointerDown={(event) => {
                      if (event.button) return;
                      event.currentTarget.setPointerCapture(event.pointerId);
                      pointer.current = event.clientY;
                      hold({ id: article.id, title: article.title, from, to: from, by: 'pointer' });
                    }}
                    onPointerMove={(event) => {
                      if (heldRef.current?.by !== 'pointer') return;
                      pointer.current = event.clientY;
                      aim(event.clientY);
                    }}
                    onPointerUp={() => heldRef.current?.by === 'pointer' && void drop()}
                    onPointerCancel={() => hold(null)}
                  >
                    <Icon name='drag' />
                  </button>
                  <StudioLink to={`articles/${article.id}`} className='st-title'>
                    {article.title}
                  </StudioLink>
                  <span>
                    <span
                      className={
                        article.status === 'published' ? 'quiet' : article.status === 'draft' ? 'tag dashed' : 'tag'
                      }
                    >
                      {statusNames[article.status]}
                    </span>
                  </span>
                  <span className='quiet'>
                    {ago(article.updatedAt)}
                    {article.updatedBy ? `, ${article.updatedBy}` : ''}
                  </span>
                  <span className='num' data-label='Views'>
                    {article.views.toLocaleString('en-US')}
                  </span>
                  <span className='num' data-label='Helpful' title={votes ? `${article.yes} of ${votes} said yes` : 'No votes yet'}>
                    {votes ? `${Math.round((article.yes / votes) * 100)}%` : '–'}
                  </span>
                </li>
              );
            })}
            {section.articles.length ? null : (
              <li className='st-none' data-line={isDragging && held.to.sectionId === section.id ? 'before' : undefined}>
                No articles yet. Readers see this section once 1 is published.
              </li>
            )}
          </ul>
        </section>
      ))}
      {editing ? (
        <SectionDialog section={editing === 'new' ? null : editing} onClose={() => setEditing(null)} />
      ) : null}
    </div>
  );
}

function SectionDialog({ section, onClose }: { section: TreeSection | null; onClose: () => void }) {
  const { run, isBusy } = useChange();
  const [title, setTitle] = useState(section?.title ?? '');
  const [summary, setSummary] = useState(section?.summary ?? '');
  return (
    <Dialog title={section ? 'Rename the section' : 'Add a section'} onClose={onClose}>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          void run('saveSection', { ...(section ? { id: section.id } : {}), title, summary }, 'Section saved').then(
            (result) => result.ok && onClose()
          );
        }}
      >
        <label className='field'>
          <span>Name</span>
          <input className='input' required maxLength={60} value={title} onChange={(event) => setTitle(event.target.value)} />
        </label>
        <label className='field'>
          <span>1 line about it</span>
          <input className='input' maxLength={200} value={summary} onChange={(event) => setSummary(event.target.value)} />
        </label>
        <footer>
          {section && !section.articles.length ? (
            <button
              type='button'
              className='button quiet'
              disabled={isBusy}
              onClick={() =>
                void run('deleteSection', { id: section.id }, 'Section deleted').then((result) => result.ok && onClose())
              }
            >
              Delete
            </button>
          ) : null}
          <button className='button primary' disabled={isBusy}>
            Save
          </button>
        </footer>
      </form>
    </Dialog>
  );
}
