import { useQuery, useQueryClient } from '@tanstack/react-query';
import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import type { OpInput, OpName, OpOutput } from '~/studio/ops';

export type Call = <K extends OpName>(
  name: K,
  ...input: OpInput<K> extends void ? [] : [OpInput<K>]
) => Promise<OpOutput<K>>;

export type StudioContextValue = {
  base: '/dashboard' | '/demo';
  isDemo: boolean;
  call: Call;
  /** Says 1 sentence at the bottom of the screen, and to screen readers. */
  notify: (message: string) => void;
};

const StudioContext = createContext<StudioContextValue | null>(null);
export const StudioProvider = StudioContext.Provider;

export function useStudio(): StudioContextValue {
  const value = useContext(StudioContext);
  if (!value) throw new Error('Studio screens need a StudioProvider.');
  return value;
}

/** Loads what a screen shows. */
export function useOp<K extends OpName>(
  name: K,
  ...input: OpInput<K> extends void ? [] : [OpInput<K>]
) {
  const { call, base } = useStudio();
  return useQuery({
    queryKey: [base, name, input[0] ?? null],
    queryFn: () => call(name, ...input),
    retry: 1
  });
}

/** Runs a change, says what went wrong, and refreshes the lists it touches. */
export function useChange() {
  const { call, notify, base } = useStudio();
  const client = useQueryClient();
  const [isBusy, setIsBusy] = useState(false);
  const run = async <K extends OpName>(
    name: K,
    input: OpInput<K>,
    done?: string
  ): Promise<{ ok: true; value: OpOutput<K> } | { ok: false }> => {
    setIsBusy(true);
    try {
      const value = await (call as (name: K, input: OpInput<K>) => Promise<OpOutput<K>>)(name, input);
      if (done) notify(done);
      return { ok: true, value };
    } catch (error) {
      notify(messageOf(error));
      return { ok: false };
    } finally {
      setIsBusy(false);
      void client.invalidateQueries({ queryKey: [base] });
    }
  };
  return { run, isBusy };
}

export const messageOf = (error: unknown) =>
  error instanceof Error && error.message ? error.message : 'Something went wrong. Try again.';

/** What a screen shows before its data arrives, and when it doesn't. */
export function Waiting({ query, rows = 6 }: { query: { isError: boolean; error: unknown; refetch: () => unknown }; rows?: number }) {
  if (query.isError)
    return (
      <div className='st-empty' role='alert'>
        <h2>This didn’t load</h2>
        <p>{messageOf(query.error)}</p>
        <button type='button' className='button' onClick={() => void query.refetch()}>
          Try again
        </button>
      </div>
    );
  return (
    <div className='st-wait' aria-busy='true'>
      <p className='sr-only'>Loading</p>
      {Array.from({ length: rows }, (_, i) => (
        <span key={i} style={{ width: `${88 - ((i * 17) % 45)}%` }} />
      ))}
    </div>
  );
}

export function Dialog({
  title,
  onClose,
  children,
  isWide
}: {
  title: string;
  onClose: () => void;
  children: ReactNode;
  isWide?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current!;
    if (!dialog.open) dialog.showModal();
  }, []);
  return (
    <dialog
      ref={ref}
      className={`st-dialog ${isWide ? 'wide' : ''}`}
      aria-label={title}
      onClose={onClose}
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) event.currentTarget.close();
      }}
    >
      <div className='st-dialog-in'>
        <header>
          <h2>{title}</h2>
          <button type='button' className='icon-button' aria-label='Close' onClick={() => ref.current?.close()}>
            <svg viewBox='0 0 24 24' width='20' height='20' fill='none' stroke='currentColor' strokeWidth='1.75' strokeLinecap='round' aria-hidden='true'>
              <path d='M5 5l14 14M19 5L5 19' />
            </svg>
          </button>
        </header>
        {children}
      </div>
    </dialog>
  );
}
