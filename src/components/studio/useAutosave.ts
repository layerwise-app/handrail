import { useCallback, useEffect, useRef, useState } from 'react';
import type { ArticleDraft, EditorArticle, SaveResult } from '~/studio/types';
import { messageOf, useStudio } from './context';

export type SaveState = 'saved' | 'waiting' | 'saving' | 'failed' | 'conflict';
export type Theirs = Extract<SaveResult, { type: 'conflict' }>['theirs'];

const same = (a: ArticleDraft, b: ArticleDraft) =>
  a.title === b.title && a.summary === b.summary && a.slug === b.slug && a.body === b.body;

/**
 * Saves a draft 1 second after the last change, 1 save at a time. When someone
 * else saved first it stops and asks, instead of writing over their work.
 */
export function useAutosave(article: EditorArticle, onSaved: (slug: string) => void) {
  const { call, isDemo } = useStudio();
  const [state, setState] = useState<SaveState>('saved');
  const [error, setError] = useState('');
  const [theirs, setTheirs] = useState<Theirs | null>(null);
  const [isDirty, setIsDirty] = useState(article.isDirty);
  const [savedAt, setSavedAt] = useState(article.updatedAt);
  const revision = useRef(article.revision);
  const draft = useRef<ArticleDraft>({
    title: article.title,
    summary: article.summary,
    slug: article.slug,
    body: article.body
  });
  const saved = useRef(draft.current);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const running = useRef<Promise<boolean> | null>(null);
  const isStopped = useRef(false);

  /** Saves now. True when everything on screen is on the server. */
  const flush = useCallback(async (): Promise<boolean> => {
    clearTimeout(timer.current);
    if (running.current) await running.current;
    if (isStopped.current) return false;
    if (isDemo || same(draft.current, saved.current)) return true;
    const sending = draft.current;
    const send = async () => {
      setState('saving');
      try {
        const result = await call('saveArticle', {
          id: article.id,
          revision: revision.current,
          ...sending
        });
        if (result.type === 'conflict') {
          isStopped.current = true;
          setTheirs(result.theirs);
          setState('conflict');
          return false;
        }
        revision.current = result.revision;
        saved.current = { ...sending, slug: result.slug };
        if (draft.current.slug === sending.slug) draft.current = { ...draft.current, slug: result.slug };
        if (result.slug !== sending.slug) onSaved(result.slug);
        setIsDirty(result.isDirty);
        setSavedAt(result.updatedAt);
        setError('');
        const isDone = same(draft.current, saved.current);
        setState(isDone ? 'saved' : 'waiting');
        return isDone;
      } catch (failure) {
        setError(messageOf(failure));
        setState('failed');
        timer.current = setTimeout(() => void flush(), 8000);
        return false;
      }
    };
    running.current = send();
    const isDone = await running.current;
    running.current = null;
    return isDone || (!isStopped.current && draft.current !== sending && flush());
  }, [article.id, call, isDemo, onSaved]);

  const change = useCallback(
    (values: Partial<ArticleDraft>) => {
      draft.current = { ...draft.current, ...values };
      if (isStopped.current || isDemo) return;
      if (same(draft.current, saved.current)) return setState('saved');
      setState('waiting');
      clearTimeout(timer.current);
      timer.current = setTimeout(() => void flush(), 1000);
    },
    [flush, isDemo]
  );

  /** Puts this copy in place of theirs. Theirs stays in Versions. */
  const keepMine = useCallback(async () => {
    if (!theirs) return;
    const result = await call('replaceArticle', {
      id: article.id,
      revision: theirs.revision,
      ...draft.current
    });
    if (result.type === 'conflict') return setTheirs(result.theirs);
    revision.current = result.revision;
    saved.current = { ...draft.current, slug: result.slug };
    isStopped.current = false;
    setTheirs(null);
    setIsDirty(result.isDirty);
    setState('saved');
  }, [article.id, call, theirs]);

  useEffect(() => {
    const warn = (event: BeforeUnloadEvent) => {
      if (isDemo || same(draft.current, saved.current)) return;
      void flush();
      event.preventDefault();
    };
    window.addEventListener('beforeunload', warn);
    return () => {
      window.removeEventListener('beforeunload', warn);
      // Leaving for another screen saves what's left.
      void flush();
    };
  }, [flush, isDemo]);

  return { state, error, theirs, isDirty, setIsDirty, savedAt, revision, draft, change, flush, keepMine };
}
