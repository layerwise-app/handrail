import { useNavigate } from '@tanstack/react-router';
import { useEffect, useState } from 'react';
import { longDate, shortDate } from '~/lib/dates';
import { slugify } from '~/markdown/ids';
import type { ChangeRow, EditorData } from '~/studio/types';
import { GrowingText } from './Article';
import { useChange, useOp, useStudio, Waiting } from './context';
import { Editor } from './Editor';
import { StudioLink } from './StudioLink';

export function ChangesScreen() {
  const { base } = useStudio();
  const list = useOp('listChanges');
  const { run, isBusy } = useChange();
  const navigate = useNavigate();
  return (
    <>
      <header className='st-head'>
        <div>
          <h1>Changelog</h1>
          <p>What’s new, by date. Published entries also go out in the RSS feed.</p>
        </div>
        <button
          type='button'
          className='button'
          disabled={isBusy}
          onClick={() =>
            void run('createChange', undefined).then(
              (result) => (result.ok ? navigate({ to: `${base}/changelog/${result.value.id}` as '/dashboard' }) : undefined)
            )
          }
        >
          Add an entry
        </button>
      </header>
      {!list.data ? (
        <Waiting query={list} />
      ) : list.data.length ? (
        <ul className='st-changes'>
          {list.data.map((change) => (
            <li key={change.id}>
              <span className='quiet'>{shortDate(change.date)}</span>
              <StudioLink to={`changelog/${change.id}`} className='st-title'>
                {change.title}
              </StudioLink>
              <span className='quiet'>
                {change.type}
                {change.area ? `, ${change.area}` : ''}
              </span>
              <span className={change.status === 'published' ? 'quiet' : 'tag dashed'}>
                {change.status === 'published' ? 'Published' : 'Draft'}
              </span>
            </li>
          ))}
        </ul>
      ) : (
        <div className='st-empty'>
          <h2>No entries yet</h2>
          <p>Add 1 when something changes that a reader would notice.</p>
        </div>
      )}
    </>
  );
}

type Loaded = { change: ChangeRow; assets: EditorData['assets']; links: EditorData['links'] };

export function ChangeScreen({ id }: { id: string }) {
  const { call } = useStudio();
  const [data, setData] = useState<Loaded | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [load, setLoad] = useState(0);
  useEffect(() => {
    let isGone = false;
    setError(null);
    call('getChange', { id }).then(
      (value) => !isGone && setData(value),
      (failure: unknown) => !isGone && setError(failure)
    );
    return () => {
      isGone = true;
    };
  }, [call, id, load]);
  if (!data) return <Waiting query={{ isError: Boolean(error), error, refetch: () => setLoad(load + 1) }} />;
  return <ChangeDesk key={id} data={data} />;
}

function ChangeDesk({ data }: { data: Loaded }) {
  const { base } = useStudio();
  const { run, isBusy } = useChange();
  const navigate = useNavigate();
  const [change, setChange] = useState(data.change);
  const [saved, setSaved] = useState(data.change);
  const [isSure, setIsSure] = useState(false);
  const isChanged = JSON.stringify(change) !== JSON.stringify(saved);
  const set = (values: Partial<ChangeRow>) => setChange((current) => ({ ...current, ...values }));

  const save = async (status: ChangeRow['status'], done: string) => {
    const sending = { ...change, status, title: change.title || 'Untitled entry' };
    const result = await run('saveChange', sending, done);
    if (!result.ok) return;
    const next = { ...sending, revision: result.value.revision };
    setSaved(next);
    setChange(next);
  };

  useEffect(() => {
    if (!isChanged) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [isChanged]);

  return (
    <div className='ed-desk'>
      <div className='ed-head'>
        <p className='ed-status'>
          <span className={`tag ${saved.status === 'published' ? 'on' : 'dashed'}`}>
            {saved.status === 'published' ? 'Published' : 'Draft'}
          </span>
          <span role='status'>{isChanged ? 'Not saved yet' : 'Saved'}</span>
        </p>
        <div className='ed-actions'>
          <button
            type='button'
            className='button small quiet'
            disabled={isBusy}
            onClick={() =>
              isSure
                ? void run('deleteChange', { id: change.id }, 'Entry deleted').then(
                    (result) => (result.ok ? navigate({ to: `${base}/changelog` as '/dashboard' }) : undefined)
                  )
                : setIsSure(true)
            }
          >
            {isSure ? 'Yes, delete it' : 'Delete'}
          </button>
          {saved.status === 'published' ? (
            <button type='button' className='button small quiet' disabled={isBusy} onClick={() => void save('draft', 'The entry is a draft again')}>
              Take it off the site
            </button>
          ) : (
            <button type='button' className='button small quiet' disabled={isBusy || !isChanged} onClick={() => void save('draft', 'Draft saved')}>
              Save draft
            </button>
          )}
          <button
            type='button'
            className='button small primary'
            disabled={isBusy || (saved.status === 'published' && !isChanged)}
            onClick={() => void save('published', 'Published')}
          >
            {saved.status === 'published' ? 'Publish changes' : 'Publish'}
          </button>
        </div>
      </div>
      <div className='st-change-fields'>
        <label className='field'>
          <span>Date</span>
          <input className='input small' type='date' required value={change.date} onChange={(event) => set({ date: event.target.value })} />
        </label>
        <label className='field'>
          <span>Type</span>
          <select className='input small' value={change.type} onChange={(event) => set({ type: event.target.value as ChangeRow['type'] })}>
            <option>Added</option>
            <option>Changed</option>
            <option>Fixed</option>
          </select>
        </label>
        <label className='field'>
          <span>Part of the product</span>
          <input className='input small' value={change.area} maxLength={40} onChange={(event) => set({ area: event.target.value })} />
        </label>
        <label className='field'>
          <span>Address</span>
          <input
            className='input small'
            value={change.slug}
            spellCheck={false}
            onChange={(event) => set({ slug: event.target.value })}
            onBlur={() => set({ slug: slugify(change.slug) || slugify(change.title) || change.slug })}
          />
        </label>
      </div>
      <article className='ed-page'>
        <p className='crumbs'>{change.date ? longDate(change.date) : 'No date'}</p>
        <GrowingText
          className='title'
          label='Title'
          placeholder='Title'
          maxLength={120}
          value={change.title === 'Untitled entry' ? '' : change.title}
          onChange={(title) =>
            set(/^entry-[0-9a-f]{8}$/.test(data.change.slug) && saved.status === 'draft' ? { title, slug: slugify(title) || data.change.slug } : { title })
          }
        />
        <GrowingText
          className='lede'
          label='Summary'
          placeholder='1 sentence for the list and the feed'
          maxLength={300}
          value={change.summary}
          onChange={(summary) => set({ summary })}
        />
        <div className='article-meta' />
        <Editor body={data.change.body} assets={data.assets} links={data.links} isDev={false} onChange={(body) => set({ body })} />
      </article>
    </div>
  );
}
