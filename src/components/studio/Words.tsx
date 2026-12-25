import { useEffect, useState } from 'react';
import { useChange, useOp, Waiting } from './context';

export function WordsScreen() {
  const groups = useOp('listSynonyms');
  return (
    <>
      <header className='st-head'>
        <div>
          <h1>Search words</h1>
          <p>
            Words in 1 line mean the same to search. People type “faucet”, your articles say “tap”, and they still
            find it. Typos and plurals are handled already.
          </p>
        </div>
      </header>
      <Row key={`new${groups.data?.length}`} />
      {!groups.data ? (
        <Waiting query={groups} />
      ) : groups.data.length ? (
        <ul className='st-words'>
          {[...groups.data].reverse().map((group) => (
            <li key={group.id}>
              <Row group={group} />
            </li>
          ))}
        </ul>
      ) : (
        <div className='st-empty'>
          <h2>No synonyms yet</h2>
          <p>Add the first line above, such as “tap, faucet, spigot”.</p>
        </div>
      )}
    </>
  );
}

function Row({ group }: { group?: { id: string; terms: string[] } }) {
  const { run, isBusy } = useChange();
  const text = group?.terms.join(', ') ?? '';
  const [value, setValue] = useState(text);
  useEffect(() => setValue(text), [text]);
  const isChanged = value.trim() !== text;
  return (
    <form
      className='st-word'
      onSubmit={(event) => {
        event.preventDefault();
        void run(
          'saveSynonym',
          { ...(group ? { id: group.id } : {}), terms: value.split(',') },
          'Saved. Search uses it now.'
        ).then((result) => result.ok && !group && setValue(''));
      }}
    >
      <input
        className='input'
        aria-label={group ? `Words that mean ${group.terms[0]}` : 'New words that mean the same'}
        placeholder='tap, faucet, spigot'
        value={value}
        onChange={(event) => setValue(event.target.value)}
      />
      {group && !isChanged ? (
        <button
          type='button'
          className='button small quiet'
          disabled={isBusy}
          onClick={() => void run('deleteSynonym', { id: group.id }, 'Removed')}
        >
          Remove
        </button>
      ) : (
        <button className='button small primary' disabled={isBusy || !value.trim()}>
          {group ? 'Save' : 'Add'}
        </button>
      )}
    </form>
  );
}
