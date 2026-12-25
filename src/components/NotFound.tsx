import { config } from '~/handrail.config';

export function NotFound() {
  return (
    <div className='page'>
      <h1 className='title'>This page isn’t here</h1>
      <p className='lede max-w-[41.5rem]'>
        The address may have a typo, or the article was taken down. Search for what you need, or
        start from the contents.
      </p>
      <form action='/search' className='mt-6 flex max-w-xl gap-2'>
        <input
          type='search'
          name='q'
          className='input'
          aria-label={`Search ${config.product} help`}
        />
        <button className='button primary'>Search</button>
      </form>
      <p className='mt-6'>
        <a className='link' href='/#contents'>
          See the contents
        </a>
      </p>
    </div>
  );
}
