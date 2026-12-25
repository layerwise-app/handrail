import { useRouter, type ErrorComponentProps } from '@tanstack/react-router';

export function DefaultCatchBoundary({ error }: ErrorComponentProps) {
  const router = useRouter();
  console.error(error);
  return (
    <div className='page'>
      <h1 className='title'>This page didn’t load</h1>
      <p className='lede max-w-[41.5rem]'>
        Something went wrong on our side. Your connection may also have dropped for a moment.
      </p>
      <p className='mt-6 flex gap-3'>
        <button className='button primary' onClick={() => void router.invalidate()}>
          Try again
        </button>
        <a className='button' href='/'>
          Go to the start
        </a>
      </p>
    </div>
  );
}
