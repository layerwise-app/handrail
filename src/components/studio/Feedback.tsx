import { useState } from 'react';
import { config } from '~/handrail.config';
import { ago } from '~/lib/dates';
import type { FeedbackItem } from '~/studio/types';
import { useChange, useOp, Waiting } from './context';

const filters = {
  new: 'New',
  open: 'In progress',
  done: 'Done',
  votes: 'Votes'
} as const;
type Filter = keyof typeof filters;

const isVote = (item: FeedbackItem) => item.kind === 'answer' && !item.text;
const belongs = (item: FeedbackItem, filter: Filter) =>
  filter === 'votes' ? isVote(item) : !isVote(item) && item.status === filter;

export function FeedbackScreen() {
  const list = useOp('listFeedback');
  const [filter, setFilter] = useState<Filter>('new');
  const items = list.data?.filter((item) => belongs(item, filter)) ?? [];
  return (
    <>
      <header className='st-head'>
        <div>
          <h1>Feedback</h1>
          <p>Messages from the contact form, and what people said under an article.</p>
        </div>
      </header>
      <div className='st-filters' role='group' aria-label='Show'>
        {(Object.keys(filters) as Filter[]).map((name) => (
          <button key={name} type='button' aria-pressed={name === filter} onClick={() => setFilter(name)}>
            {filters[name]} <span>{list.data?.filter((item) => belongs(item, name)).length ?? ''}</span>
          </button>
        ))}
      </div>
      {!list.data ? (
        <Waiting query={list} />
      ) : items.length ? (
        <ul className='st-feedback'>
          {items.map((item) => (
            <Item key={item.id} item={item} />
          ))}
        </ul>
      ) : (
        <div className='st-empty'>
          <h2>{filter === 'new' ? 'Nothing new' : filter === 'votes' ? 'No votes yet' : 'Nothing here'}</h2>
          <p>
            {filter === 'new'
              ? 'New messages and notes land here first. Set them to In progress or Done as you go.'
              : filter === 'votes'
                ? 'A yes or no without a sentence is counted here, and in the Articles list.'
                : `Things you mark as ${filters[filter]} move here.`}
          </p>
        </div>
      )}
    </>
  );
}

function Item({ item }: { item: FeedbackItem }) {
  const { run } = useChange();
  const [note, setNote] = useState(item.note);
  const save = (status: FeedbackItem['status'], text: string) =>
    run('updateFeedback', { id: item.id, status, note: text }, 'Saved');
  if (isVote(item))
    return (
      <li className='st-vote'>
        <span className={`tag ${item.isHelpful ? 'on' : 'dashed'}`}>{item.isHelpful ? 'Solved it' : 'Didn’t solve it'}</span>
        <ArticleLink item={item} />
        <span className='quiet'>{ago(item.createdAt)}</span>
      </li>
    );
  return (
    <li>
      <div className='st-said'>
        <p className='quiet'>
          {item.kind === 'message' ? (
            <>
              <strong>{item.name}</strong> wrote {ago(item.createdAt)}
            </>
          ) : (
            <>
              <span className={`tag ${item.isHelpful ? 'on' : 'dashed'}`}>
                {item.isHelpful ? 'Solved it' : 'Didn’t solve it'}
              </span>{' '}
              {ago(item.createdAt)}, under <ArticleLink item={item} />
            </>
          )}
        </p>
        <p className='st-text'>{item.text}</p>
        {item.query ? <p className='quiet'>Searched for “{item.query}” first</p> : null}
        {item.email ? (
          <p>
            <a
              className='link'
              href={`mailto:${item.email}?subject=${encodeURIComponent(`Your message to ${config.product}`)}`}
            >
              Reply to {item.email}
            </a>
          </p>
        ) : null}
      </div>
      <div className='st-side'>
        <label className='field'>
          <span>Status</span>
          <select
            className='input small'
            value={item.status}
            onChange={(event) => void save(event.target.value as FeedbackItem['status'], note)}
          >
            <option value='new'>New</option>
            <option value='open'>In progress</option>
            <option value='done'>Done</option>
          </select>
        </label>
        <label className='field'>
          <span>Note for the team</span>
          <textarea
            className='input small'
            rows={2}
            maxLength={2000}
            value={note}
            onChange={(event) => setNote(event.target.value)}
            onBlur={() => note !== item.note && void save(item.status, note)}
          />
        </label>
      </div>
    </li>
  );
}

const ArticleLink = ({ item }: { item: FeedbackItem }) =>
  item.article ? (
    <a className='link' href={item.article.path} target='_blank' rel='noreferrer'>
      {item.article.title}
    </a>
  ) : (
    <span>a deleted article</span>
  );
