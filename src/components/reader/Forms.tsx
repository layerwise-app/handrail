import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { config } from '~/handrail.config';
import { loadEngine } from '~/search/client';
import type { SearchHit } from '~/search/engine';
import { suggest as suggestAnswers } from '~/search/suggest';
import type { FormResult } from '~/server/forms';
import { SmartLink } from './Inline';

const Trap = () => (
  <div className='trap' aria-hidden='true'>
    <label>
      Leave this empty
      <input name='website' tabIndex={-1} autoComplete='off' />
    </label>
  </div>
);

async function send(url: string, form: FormData): Promise<FormResult> {
  try {
    const response = await fetch(url, {
      method: 'POST',
      body: form,
      headers: { accept: 'application/json' }
    });
    return (await response.json()) as FormResult;
  } catch {
    return {
      ok: false,
      errors: { form: 'We couldn’t reach the server. Check your connection and try again.' }
    };
  }
}

const storage = {
  get: (key: string) => {
    try {
      return localStorage.getItem(key);
    } catch {
      return null;
    }
  },
  set: (key: string, value: string) => {
    try {
      localStorage.setItem(key, value);
    } catch {
      // Not remembered, and that's fine: the server keeps 1 answer each.
    }
  }
};

/** "Did this solve it?" Yes or no first, then an optional sentence. */
export function AnswerForm({ articleId, path }: { articleId: string; path: string }) {
  const key = `handrail-answer-${articleId}`;
  const [answer, setAnswer] = useState<'yes' | 'no' | null>(null);
  const [isDone, setIsDone] = useState(false);
  const [error, setError] = useState('');
  const [isSending, setIsSending] = useState(false);

  useEffect(() => {
    setAnswer(null);
    setIsDone(Boolean(storage.get(key)));
    setError('');
  }, [key]);

  const submit = async (form: FormData) => {
    setIsSending(true);
    setError('');
    const result = await send('/api/answer', form);
    setIsSending(false);
    if (!result.ok) {
      setError(Object.values(result.errors)[0] ?? 'Try again.');
      return false;
    }
    storage.set(key, '1');
    return true;
  };
  const choose = async (value: 'yes' | 'no') => {
    const form = new FormData();
    form.set('article', articleId);
    form.set('answer', value);
    if (await submit(form)) setAnswer(value);
  };

  return (
    <section className='answer' id='answer'>
      {isDone ? (
        <p role='status'>Thanks. The person who wrote this page will see it.</p>
      ) : answer ? (
        <form
          onSubmit={(event: FormEvent<HTMLFormElement>) => {
            event.preventDefault();
            const form = new FormData(event.currentTarget);
            if (!String(form.get('text')).trim()) return setIsDone(true);
            void submit(form).then((ok) => ok && setIsDone(true));
          }}
        >
          <input type='hidden' name='article' value={articleId} />
          <input type='hidden' name='answer' value={answer} />
          <Trap />
          <label className='field'>
            <span>
              {answer === 'yes' ? 'Good. Anything we could make clearer?' : 'Sorry. What was missing?'}
            </span>
            <small>Optional. 1 sentence is plenty.</small>
            <textarea name='text' className='input' rows={3} maxLength={500} autoFocus />
          </label>
          <button className='button mt-3' disabled={isSending}>
            {isSending ? 'Sending…' : 'Send'}
          </button>
        </form>
      ) : (
        <form
          action='/api/answer'
          method='post'
          className='answer-row'
          onSubmit={(event) => {
            event.preventDefault();
            const button = (event.nativeEvent as SubmitEvent).submitter as HTMLButtonElement;
            void choose(button.value as 'yes' | 'no');
          }}
        >
          <h2>Did this solve it?</h2>
          <input type='hidden' name='article' value={articleId} />
          <input type='hidden' name='back' value={path} />
          <Trap />
          <span className='flex gap-2'>
            <button className='button' name='answer' value='yes' disabled={isSending}>
              Yes
            </button>
            <button className='button' name='answer' value='no' disabled={isSending}>
              No
            </button>
          </span>
        </form>
      )}
      {/* Without JavaScript the server sends the reader here, and only then it shows. */}
      <p id='answered' className='hidden pt-3 target:block'>
        Thanks. Your answer is saved.
      </p>
      {error ? (
        <p className='error' role='alert'>
          {error}
        </p>
      ) : null}
    </section>
  );
}

/** The contact form. It looks for an answer while the person types. */
export function ContactForm({
  query,
  indexVersion,
  sent,
  failure
}: {
  query: string;
  indexVersion: string;
  /** Set by the server when the form was sent without JavaScript. */
  sent: boolean;
  failure: string;
}) {
  const [errors, setErrors] = useState<Record<string, string>>(
    failure ? { form: failure } : {}
  );
  const [isSending, setIsSending] = useState(false);
  const [isSent, setIsSent] = useState(sent);
  const [hits, setHits] = useState<SearchHit[]>([]);
  const form = useRef<HTMLFormElement>(null);
  const latest = useRef(0);

  const suggest = useCallback((text: string) => {
    const turn = ++latest.current;
    if (text.trim().length < 3) return setHits([]);
    void loadEngine(indexVersion)
      .then((engine) => {
        if (turn === latest.current) setHits(suggestAnswers(engine, text));
      })
      .catch(() => {});
  }, [indexVersion]);
  useEffect(() => {
    if (query) suggest(query);
  }, [query, suggest]);

  if (isSent)
    return (
      <div className='mt-8 border-t-2 border-foreground pt-6' role='status'>
        <h2 className='text-2xl'>Your message arrived</h2>
        <p className='mt-2 text-lg'>
          We’ll answer by email within {config.support.reply}. {config.support.hours}.
        </p>
      </div>
    );

  const field = (name: string) => ({
    name,
    'aria-invalid': errors[name] ? (true as const) : undefined,
    'aria-describedby': errors[name] ? `${name}-error` : undefined
  });
  const message = (name: string) =>
    errors[name] ? (
      <span className='error' id={`${name}-error`}>
        {errors[name]}
      </span>
    ) : null;

  return (
    <div className='contact'>
      <form
        ref={form}
        action='/api/contact'
        method='post'
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          setIsSending(true);
          void send('/api/contact', new FormData(event.currentTarget)).then((result) => {
            setIsSending(false);
            setErrors(result.errors);
            if (result.ok) setIsSent(true);
            else
              requestAnimationFrame(() =>
                form.current?.querySelector<HTMLElement>('[aria-invalid=true]')?.focus()
              );
          });
        }}
      >
        <input type='hidden' name='query' value={query} />
        <Trap />
        <label className='field'>
          <span>What’s happening?</span>
          <small>What you did, what you expected, and the color of the light.</small>
          <textarea
            {...field('message')}
            className='input'
            rows={6}
            maxLength={4000}
            onChange={(event) => suggest(event.target.value)}
          />
          {message('message')}
        </label>
        <label className='field'>
          <span>Your name</span>
          <input {...field('name')} className='input' autoComplete='name' maxLength={80} />
          {message('name')}
        </label>
        <label className='field'>
          <span>Your email</span>
          <small>We use it only to answer you.</small>
          <input {...field('email')} type='email' className='input' autoComplete='email' />
          {message('email')}
        </label>
        {errors.form ? (
          <p className='error mt-4' role='alert'>
            {errors.form}
          </p>
        ) : null}
        <button className='button primary mt-6' disabled={isSending}>
          {isSending ? 'Sending…' : 'Send message'}
        </button>
      </form>
      <aside className='suggest' aria-live='polite'>
        <h2>This might answer it</h2>
        {hits.length ? (
          <ul>
            {hits.map((hit) => (
              <li key={hit.article.p}>
                <SmartLink
                  className='link'
                  href={`${hit.article.p}${hit.record.i ? `#${hit.record.i}` : ''}`}
                >
                  {hit.article.t}
                </SmartLink>
                <span className='line-clamp-3'>{hit.record.t.replaceAll('\t', ' · ')}</span>
              </li>
            ))}
          </ul>
        ) : (
          <p className='mt-2 text-[0.9375rem] text-muted-foreground'>
            As you type, matching articles show up here. {config.support.urgent.question}{' '}
            <SmartLink className='link' href={config.support.urgent.href}>
              {config.support.urgent.label}
            </SmartLink>
          </p>
        )}
      </aside>
    </div>
  );
}
