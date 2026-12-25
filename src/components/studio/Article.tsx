import { useQueryClient } from '@tanstack/react-query';
import { useNavigate } from '@tanstack/react-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ago } from '~/lib/dates';
import { slugify } from '~/markdown/ids';
import type { ArticleDraft, EditorData, Problem } from '~/studio/types';
import { Icon } from '../Icon';
import { copyText } from '../reader/Guide';
import { Compare } from './Compare';
import { Dialog, messageOf, useChange, useOp, useStudio, Waiting } from './context';
import { Editor } from './Editor';
import { useAutosave } from './useAutosave';

export function ArticleScreen({ id }: { id: string }) {
  const { call, base } = useStudio();
  const [load, setLoad] = useState(0);
  const [data, setData] = useState<EditorData | null>(null);
  const [error, setError] = useState<unknown>(null);

  // Not cached: an old copy would make the next save look like a conflict.
  useEffect(() => {
    let isGone = false;
    setError(null);
    call('getArticle', { id }).then(
      (value) => !isGone && setData(value),
      (failure: unknown) => !isGone && setError(failure)
    );
    return () => {
      isGone = true;
    };
  }, [call, id, load]);

  if (!data || data.article.id !== id)
    return (
      <Waiting
        query={{ isError: Boolean(error), error, refetch: () => setLoad((n) => n + 1) }}
        rows={9}
      />
    );
  return (
    <Desk
      key={`${base}${id}${data.article.revision}${load}`}
      data={data}
      reload={() => {
        setData(null);
        setLoad((n) => n + 1);
      }}
    />
  );
}

/** A text field as tall as its words, for the title and summary. */
export function GrowingText({
  value,
  onChange,
  className,
  label,
  placeholder,
  maxLength
}: {
  value: string;
  onChange: (value: string) => void;
  className: string;
  label: string;
  placeholder: string;
  maxLength: number;
}) {
  const ref = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    const area = ref.current!;
    const fit = () => {
      area.style.height = 'auto';
      area.style.height = `${area.scrollHeight}px`;
    };
    fit();
    void document.fonts.ready.then(fit);
    window.addEventListener('resize', fit);
    return () => window.removeEventListener('resize', fit);
  }, [value]);
  return (
    <textarea
      ref={ref}
      rows={1}
      className={`ed-grow ${className}`}
      aria-label={label}
      placeholder={placeholder}
      maxLength={maxLength}
      value={value}
      onChange={(event) => onChange(event.target.value.replace(/\n/g, ' '))}
      onKeyDown={(event) => event.key === 'Enter' && event.preventDefault()}
    />
  );
}

type Panel = 'publish' | 'versions' | 'share' | 'more' | 'compare' | null;

function Desk({ data, reload }: { data: EditorData; reload: () => void }) {
  const { article } = data;
  const { base, isDemo, call } = useStudio();
  const client = useQueryClient();
  const [title, setTitle] = useState(article.title === 'Untitled article' ? '' : article.title);
  const [summary, setSummary] = useState(article.summary);
  const [slug, setSlug] = useState(article.slug);
  const [liveSlug, setLiveSlug] = useState(article.liveSlug);
  const [panel, setPanel] = useState<Panel>(null);
  const [others, setOthers] = useState<string[]>([]);
  const [newer, setNewer] = useState('');
  const save = useAutosave(article, setSlug);

  const follows = useRef(!article.liveSlug && (/^untitled/.test(article.slug) || article.slug === slugify(article.title)));
  const change = (values: Partial<ArticleDraft>) => save.change(values);

  const { state, revision } = save;
  useEffect(() => {
    if (isDemo) return;
    let isGone = false;
    const say = async () => {
      if (document.hidden) return;
      try {
        const now = await call('beHere', { id: article.id });
        if (isGone) return;
        setOthers(now.others);
        setNewer(now.revision > revision.current && state === 'saved' ? now.updatedBy : '');
      } catch {
        // The next save says so if the connection is really gone.
      }
    };
    void say();
    const timer = setInterval(() => void say(), 8000);
    return () => {
      isGone = true;
      clearInterval(timer);
    };
  }, [article.id, call, isDemo, revision, state]);
  useEffect(() => {
    if (isDemo) return;
    return () => {
      void call('leaveArticle', { id: article.id }).catch(() => {});
      void client.invalidateQueries({ queryKey: [base] });
    };
  }, [article.id, base, call, client, isDemo]);

  const status = !liveSlug ? 'Draft' : save.isDirty ? 'Changes not published' : 'Published';
  const saving = isDemo
    ? 'Demo: nothing is saved'
    : {
        saved: `Saved ${ago(save.savedAt)}`,
        waiting: 'Saving soon',
        saving: 'Saving…',
        failed: `Not saved. ${save.error}`,
        conflict: 'Not saved: choose a copy'
      }[state];
  const kindPath = article.kind === 'developer' ? 'developers' : 'help';

  return (
    <div className='ed-desk'>
      <div className='ed-head'>
        <p className='ed-status'>
          <span className={`tag ${!liveSlug ? 'dashed' : save.isDirty ? '' : 'on'}`}>{status}</span>
          <span role='status' data-bad={state === 'failed' || state === 'conflict' || undefined}>
            {saving}
          </span>
        </p>
        <div className='ed-actions'>
          <button type='button' className='button small quiet' onClick={() => setPanel('versions')}>
            Versions
          </button>
          <button type='button' className='button small quiet' onClick={() => setPanel('share')}>
            Share draft
          </button>
          <button type='button' className='button small quiet' onClick={() => setPanel('more')}>
            More
          </button>
          <button type='button' className='button small primary' onClick={() => setPanel('publish')}>
            Publish
          </button>
        </div>
      </div>

      {save.theirs ? (
        <div className='ed-alert' role='alert'>
          <p>
            <strong>{save.theirs.updatedBy} saved this article while you were writing.</strong> Your
            copy is kept in Versions, so nothing is lost. Which one goes on?
          </p>
          <div>
            <button type='button' className='button small' onClick={() => setPanel('compare')}>
              Compare
            </button>
            <button type='button' className='button small' onClick={reload}>
              Use theirs
            </button>
            <button type='button' className='button small primary' onClick={() => void save.keepMine()}>
              Use mine
            </button>
          </div>
        </div>
      ) : newer ? (
        <div className='ed-alert' role='status'>
          <p>
            <strong>{newer} saved a newer copy.</strong> You have no unsaved changes.
          </p>
          <div>
            <button type='button' className='button small' onClick={reload}>
              Show it
            </button>
          </div>
        </div>
      ) : others.length ? (
        <div className='ed-alert' role='status'>
          <p>
            <strong>
              {others.join(' and ')} {others.length === 1 ? 'is' : 'are'} here too.
            </strong>{' '}
            If you both change something, you’ll be asked which copy to keep.
          </p>
        </div>
      ) : null}

      <article className={`ed-page ${article.kind === 'developer' ? 'ed-dev' : ''}`}>
        <p className='crumbs'>{article.sectionTitle}</p>
        <GrowingText
          className='title'
          label='Title'
          placeholder='Title'
          maxLength={120}
          value={title}
          onChange={(value) => {
            setTitle(value);
            const next = value || 'Untitled article';
            if (follows.current) {
              const auto = slugify(next);
              setSlug(auto);
              change({ title: next, slug: auto });
            } else change({ title: next });
          }}
        />
        <GrowingText
          className='lede'
          label='Summary'
          placeholder='1 or 2 sentences. Search engines show them too.'
          maxLength={300}
          value={summary}
          onChange={(value) => {
            setSummary(value);
            change({ summary: value });
          }}
        />
        <div className='article-meta' />
        <Editor
          body={article.body}
          assets={data.assets}
          links={data.links}
          isDev={article.kind === 'developer'}
          onChange={(body) => change({ body })}
        />
      </article>

      {panel === 'publish' ? (
        <PublishPanel
          id={article.id}
          slug={slug}
          liveSlug={liveSlug}
          kindPath={kindPath}
          save={save}
          onSlug={(value) => {
            follows.current = false;
            setSlug(value);
            change({ slug: slugify(value) });
          }}
          onPublished={(live) => {
            setLiveSlug(live);
            setSlug(live);
            follows.current = false;
            save.setIsDirty(false);
          }}
          onClose={() => setPanel(null)}
        />
      ) : null}
      {panel === 'versions' ? (
        <VersionsPanel id={article.id} save={save} onRestored={reload} onClose={() => setPanel(null)} />
      ) : null}
      {panel === 'share' ? (
        <SharePanel id={article.id} token={article.previewToken} flush={save.flush} onClose={() => setPanel(null)} />
      ) : null}
      {panel === 'more' ? (
        <MorePanel
          data={data}
          liveSlug={liveSlug}
          kindPath={kindPath}
          onUnpublished={() => {
            setLiveSlug(null);
            save.setIsDirty(false);
          }}
          onClose={() => setPanel(null)}
        />
      ) : null}
      {panel === 'compare' && save.theirs ? (
        <Dialog title={`From ${save.theirs.updatedBy}’s copy to yours`} onClose={() => setPanel(null)} isWide>
          <Compare before={save.theirs} after={save.draft.current} />
        </Dialog>
      ) : null}
    </div>
  );
}

type Save = ReturnType<typeof useAutosave>;

function PublishPanel({
  id,
  slug,
  liveSlug,
  kindPath,
  save,
  onSlug,
  onPublished,
  onClose
}: {
  id: string;
  slug: string;
  liveSlug: string | null;
  kindPath: string;
  save: Save;
  onSlug: (slug: string) => void;
  onPublished: (slug: string) => void;
  onClose: () => void;
}) {
  const { call, isDemo } = useStudio();
  const client = useQueryClient();
  const [problems, setProblems] = useState<Problem[] | null>(null);
  const [note, setNote] = useState('');
  const [error, setError] = useState('');
  const [isBusy, setIsBusy] = useState(false);
  const [done, setDone] = useState('');
  const { flush } = save;

  useEffect(() => {
    let isGone = false;
    void (async () => {
      await flush();
      try {
        const found = await call('checkArticle', { id });
        if (!isGone) setProblems(found);
      } catch (failure) {
        if (!isGone) setError(messageOf(failure));
      }
    })();
    return () => {
      isGone = true;
    };
  }, [call, flush, id]);

  const publish = async () => {
    setError('');
    setIsBusy(true);
    try {
      if (!isDemo && !(await flush())) {
        setError(save.error || 'The last changes aren’t saved yet. Close this and look at the top of the page.');
        return;
      }
      const result = await call('publishArticle', { id, revision: save.revision.current, note });
      onPublished(result.liveSlug);
      setDone(`/${kindPath}/${result.liveSlug}`);
      void client.invalidateQueries();
    } catch (failure) {
      setError(messageOf(failure));
    } finally {
      setIsBusy(false);
    }
  };

  if (done)
    return (
      <Dialog title='Published' onClose={onClose}>
        <p>Readers can open it now, and search finds it.</p>
        <p>
          <a className='link' href={done} target='_blank' rel='noreferrer'>
            {done}
          </a>
        </p>
      </Dialog>
    );
  return (
    <Dialog title='Publish' onClose={onClose}>
      <label className='field'>
        <span>Address</span>
        <span className='st-address'>
          <span>/{kindPath}/</span>
          <input className='input' value={slug} spellCheck={false} onChange={(event) => onSlug(event.target.value)} />
        </span>
      </label>
      {liveSlug && slugify(slug) !== liveSlug ? (
        <p className='st-hint'>
          Old links keep working: /{kindPath}/{liveSlug} will lead to the new address.
        </p>
      ) : null}
      <label className='field'>
        <span>What changed</span>
        <small>For your team, in Versions. You can leave it empty.</small>
        <input className='input' value={note} maxLength={200} onChange={(event) => setNote(event.target.value)} />
      </label>
      <section className='st-problems' aria-live='polite'>
        <h3>{problems === null ? 'Checking links and pictures…' : problems.length ? `Look at ${problems.length === 1 ? 'this' : `these ${problems.length}`} first` : 'Links and pictures are fine'}</h3>
        {problems?.length ? (
          <ul>
            {problems.map((problem, i) => (
              <li key={i}>
                <Icon name='warning' />
                <span>
                  <strong>{problem.message}</strong>
                  {problem.detail}
                </span>
              </li>
            ))}
          </ul>
        ) : null}
      </section>
      {error ? (
        <p className='error' role='alert'>
          {error}
        </p>
      ) : null}
      <footer>
        <button type='button' className='button quiet' onClick={onClose}>
          Keep writing
        </button>
        <button type='button' className='button primary' disabled={isBusy || problems === null} onClick={() => void publish()}>
          {isBusy ? 'Publishing…' : problems?.length ? 'Publish anyway' : 'Publish'}
        </button>
      </footer>
    </Dialog>
  );
}

function VersionsPanel({ id, save, onRestored, onClose }: { id: string; save: Save; onRestored: () => void; onClose: () => void }) {
  const { call } = useStudio();
  const { run, isBusy } = useChange();
  const versions = useOp('listVersions', { id });
  const [chosen, setChosen] = useState<string | null>(null);
  const [old, setOld] = useState<ArticleDraft | null>(null);
  const [error, setError] = useState('');
  const at = chosen ?? versions.data?.[0]?.id ?? null;
  useEffect(() => {
    if (!at) return;
    let isGone = false;
    setOld(null);
    call('getVersion', { id: at }).then(
      (value) => !isGone && setOld(value),
      (failure: unknown) => !isGone && setError(messageOf(failure))
    );
    return () => {
      isGone = true;
    };
  }, [at, call]);
  return (
    <Dialog title='Versions' onClose={onClose} isWide>
      {!versions.data ? (
        <Waiting query={versions} rows={4} />
      ) : versions.data.length ? (
        <div className='st-versions'>
          <ol>
            {versions.data.map((version) => (
              <li key={version.id}>
                <button type='button' aria-pressed={version.id === at} onClick={() => setChosen(version.id)}>
                  <strong>
                    {version.number}
                    {version.isLive ? ' · live now' : version.kind === 'kept' ? ' · kept copy' : ''}
                  </strong>
                  <span>
                    {ago(version.createdAt)}, {version.createdBy}
                  </span>
                  {version.note ? <span>{version.note}</span> : null}
                </button>
              </li>
            ))}
          </ol>
          <div>
            <p className='st-hint'>From this version to the draft you’re writing.</p>
            {error ? <p className='error'>{error}</p> : old ? <Compare before={old} after={save.draft.current} /> : <Waiting query={{ isError: false, error: null, refetch: () => {} }} rows={4} />}
            <footer>
              <button
                type='button'
                className='button'
                disabled={isBusy || !old}
                onClick={() =>
                  void (async () => {
                    await save.flush();
                    const result = await run(
                      'restoreVersion',
                      { id: at!, revision: save.revision.current },
                      'Restored as a draft. Publish it when you’re ready.'
                    );
                    if (result.ok) onRestored();
                  })()
                }
              >
                Restore this version
              </button>
            </footer>
          </div>
        </div>
      ) : (
        <p>No versions yet. 1 is kept each time you publish.</p>
      )}
    </Dialog>
  );
}

function SharePanel({ id, token, flush, onClose }: { id: string; token: string | null; flush: Save['flush']; onClose: () => void }) {
  const { run, isBusy } = useChange();
  const [current, setCurrent] = useState(token);
  const [isCopied, setIsCopied] = useState(false);
  const link = current ? `${window.location.origin}/preview/${current}` : '';
  return (
    <Dialog title='Share the draft' onClose={onClose}>
      <p>Anyone with the link can read this draft, without an account. Turn it off whenever you want.</p>
      {current ? (
        <>
          <label className='field mt-4'>
            <span>Preview link</span>
            <input className='input' readOnly value={link} onFocus={(event) => event.target.select()} />
          </label>
          <footer>
            <button
              type='button'
              className='button quiet'
              disabled={isBusy}
              onClick={() =>
                void run('unshareArticle', { id }, 'The preview link is off').then((result) => result.ok && setCurrent(null))
              }
            >
              Turn off the link
            </button>
            <button
              type='button'
              className='button primary'
              onClick={() => void copyText(link).then(() => setIsCopied(true))}
            >
              {isCopied ? 'Copied' : 'Copy the link'}
            </button>
          </footer>
        </>
      ) : (
        <footer>
          <button
            type='button'
            className='button primary'
            disabled={isBusy}
            onClick={() =>
              void (async () => {
                await flush();
                const result = await run('shareArticle', { id });
                if (result.ok) setCurrent(result.value.token);
              })()
            }
          >
            Make a preview link
          </button>
        </footer>
      )}
    </Dialog>
  );
}

function MorePanel({
  data,
  liveSlug,
  kindPath,
  onUnpublished,
  onClose
}: {
  data: EditorData;
  liveSlug: string | null;
  kindPath: string;
  onUnpublished: () => void;
  onClose: () => void;
}) {
  const { article, people } = data;
  const { base } = useStudio();
  const { run, isBusy } = useChange();
  const navigate = useNavigate();
  const [owner, setOwner] = useState(article.ownerId);
  const [isSure, setIsSure] = useState(false);
  const goBack = useCallback(() => void navigate({ to: base as '/dashboard' }), [base, navigate]);
  return (
    <Dialog title='More' onClose={onClose}>
      <label className='field'>
        <span>Who looks after this article</span>
        <select
          className='input'
          value={owner}
          onChange={(event) => {
            const userId = event.target.value;
            void run('setArticleOwner', { id: article.id, userId }).then((result) => result.ok && setOwner(userId));
          }}
        >
          <option value=''>Nobody yet</option>
          {people.map((person) => (
            <option key={person.id} value={person.id}>
              {person.name}
            </option>
          ))}
        </select>
      </label>
      {liveSlug ? (
        <>
          <p className='mt-5'>
            <a className='link' href={`/${kindPath}/${liveSlug}`} target='_blank' rel='noreferrer'>
              Open the published article
            </a>
          </p>
          <div className='st-danger'>
            <p>Take it off the site. It becomes a draft again, and its address stops working.</p>
            <button
              type='button'
              className='button'
              disabled={isBusy}
              onClick={() =>
                void run('unpublishArticle', { id: article.id }, 'The article is a draft again').then((result) => {
                  if (!result.ok) return;
                  onUnpublished();
                  onClose();
                })
              }
            >
              Take it off the site
            </button>
          </div>
        </>
      ) : (
        <div className='st-danger'>
          <p>Delete this draft and all its versions. This can’t be undone.</p>
          <button
            type='button'
            className='button'
            disabled={isBusy}
            onClick={() =>
              isSure
                ? void run('deleteArticle', { id: article.id }, 'Draft deleted').then((result) => result.ok && goBack())
                : setIsSure(true)
            }
          >
            {isSure ? 'Yes, delete it' : 'Delete the draft'}
          </button>
        </div>
      )}
    </Dialog>
  );
}
