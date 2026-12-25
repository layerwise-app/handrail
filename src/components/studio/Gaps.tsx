import { useNavigate } from '@tanstack/react-router';
import { useState } from 'react';
import { ago } from '~/lib/dates';
import type { Gap } from '~/studio/types';
import { useChange, useOp, useStudio, Waiting } from './context';

export function GapsScreen() {
  const gaps = useOp('listGaps');
  const synonyms = useOp('listSynonyms');
  const nothing = gaps.data?.filter((gap) => gap.reason === 'nothing') ?? [];
  const ignored = gaps.data?.filter((gap) => gap.reason === 'ignored') ?? [];
  const groups = synonyms.data ?? [];
  return (
    <>
      <header className='st-head'>
        <div>
          <h1>Gaps</h1>
          <p>What people looked for and didn’t get, in the last 90 days. A gap closes by itself once search finds something.</p>
        </div>
      </header>
      {!gaps.data ? (
        <Waiting query={gaps} />
      ) : gaps.data.length === 0 ? (
        <div className='st-empty'>
          <h2>No gaps</h2>
          <p>Every search found something, and someone opened it. New gaps show up here the moment they happen.</p>
        </div>
      ) : (
        <>
          {nothing.length ? (
            <section className='st-section'>
              <h2>Found nothing</h2>
              <ul>
                {nothing.map((gap) => (
                  <GapRow key={gap.label} gap={gap} groups={groups} />
                ))}
              </ul>
            </section>
          ) : null}
          {ignored.length ? (
            <section className='st-section'>
              <h2>Nobody opened a result</h2>
              <ul>
                {ignored.map((gap) => (
                  <GapRow key={gap.label} gap={gap} groups={groups} />
                ))}
              </ul>
            </section>
          ) : null}
        </>
      )}
    </>
  );
}

function GapRow({ gap, groups }: { gap: Gap; groups: { id: string; terms: string[] }[] }) {
  const { base } = useStudio();
  const { run, isBusy } = useChange();
  const navigate = useNavigate();
  const [isAdding, setIsAdding] = useState(false);
  const [word, setWord] = useState(gap.label);
  const [other, setOther] = useState('');
  const label = gap.label[0]!.toUpperCase() + gap.label.slice(1);

  const addSynonym = async () => {
    const meaning = other.trim().toLowerCase();
    const group = groups.find((item) => item.terms.includes(meaning));
    const result = await run(
      'saveSynonym',
      group ? { id: group.id, terms: [...group.terms, word] } : { terms: [meaning, word] },
      `Search now reads “${word}” as “${meaning}”`
    );
    if (!result.ok) return;
    await run('closeGap', { queries: gap.queries.map((item) => item.query) });
  };

  return (
    <li className='st-gap'>
      <div>
        <h3>{gap.label}</h3>
        <p className='quiet'>
          {gap.count} {gap.count === 1 ? 'search' : 'searches'}, last {ago(gap.lastAt)}
        </p>
        {gap.queries.length > 1 ? (
          <p className='quiet'>
            Also:{' '}
            {gap.queries
              .slice(1, 6)
              .map((item) => item.query)
              .join(', ')}
          </p>
        ) : null}
      </div>
      <div className='ed-row'>
        <button
          type='button'
          className='button small'
          disabled={isBusy}
          onClick={() =>
            void run('createArticle', { sectionId: '', title: label }).then(
              (result) => (result.ok ? navigate({ to: `${base}/articles/${result.value.id}` as '/dashboard' }) : undefined)
            )
          }
        >
          Start an article
        </button>
        <button type='button' className='button small quiet' aria-expanded={isAdding} onClick={() => setIsAdding(!isAdding)}>
          Add a synonym
        </button>
        <button
          type='button'
          className='button small quiet'
          disabled={isBusy}
          onClick={() => void run('closeGap', { queries: gap.queries.map((item) => item.query) }, 'Gap closed')}
        >
          Not a gap
        </button>
      </div>
      {isAdding ? (
        <form
          className='st-synonym'
          onSubmit={(event) => {
            event.preventDefault();
            void addSynonym();
          }}
        >
          <input
            className='input small'
            aria-label='Word people type'
            required
            value={word}
            onChange={(event) => setWord(event.target.value)}
          />
          <span>means the same as</span>
          <input
            className='input small'
            aria-label='Word in your articles'
            placeholder='a word in your articles'
            list='st-words'
            required
            autoFocus
            value={other}
            onChange={(event) => setOther(event.target.value)}
          />
          <datalist id='st-words'>
            {groups.flatMap((group) => group.terms.map((term) => <option key={`${group.id}${term}`} value={term} />))}
          </datalist>
          <button className='button small primary' disabled={isBusy}>
            Add
          </button>
        </form>
      ) : null}
    </li>
  );
}
