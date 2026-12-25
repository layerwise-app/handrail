import { Link, useRouterState } from '@tanstack/react-router';
import { useTheme } from 'next-themes';
import { useEffect, useState, type ReactNode } from 'react';
import { config } from '~/handrail.config';
import { markLine } from '~/search/client';
import type { ContentsSection } from '~/server/public';
import { Icon, Mark } from '../Icon';
import { Search } from './Search';

export type ShellData = { contents: ContentsSection[]; indexVersion: string };

export function ThemeButton() {
  const { setTheme } = useTheme();
  return (
    <button
      type='button'
      className='icon-button js-only'
      aria-label='Switch between light and dark'
      onClick={() =>
        setTheme(document.documentElement.classList.contains('dark') ? 'light' : 'dark')
      }
    >
      <span className='dark:hidden'>
        <Icon name='moon' />
      </span>
      <span className='hidden dark:inline'>
        <Icon name='sun' />
      </span>
    </button>
  );
}

export function Shell({ data, children }: { data: ShellData; children: ReactNode }) {
  const [isSearching, setIsSearching] = useState(false);
  const { pathname, hash } = useRouterState({
    select: (state) => ({
      pathname: state.resolvedLocation?.pathname ?? state.location.pathname,
      hash: state.resolvedLocation?.hash ?? state.location.hash
    }),
    structuralSharing: true
  });
  const isHome = pathname === '/';

  useEffect(() => {
    document.documentElement.dataset.js = '';
    const openAll = () => {
      for (const box of document.querySelectorAll('details')) box.open = true;
    };
    window.addEventListener('beforeprint', openAll);
    return () => window.removeEventListener('beforeprint', openAll);
  }, []);
  useEffect(() => {
    markLine(hash);
    const again = () => markLine(window.location.hash.slice(1));
    window.addEventListener('hashchange', again);
    return () => window.removeEventListener('hashchange', again);
  }, [pathname, hash]);

  return (
    <>
      <a className='skip' href='#main'>
        Skip to the page
      </a>
      <header className='site-header'>
        <div className='site-header-in'>
          <Link to='/' className='wordmark'>
            <Mark />
            {config.siteName}
          </Link>
          {isHome && !isSearching ? null : (
            <Search
              key='header'
              isHeader
              indexVersion={data.indexVersion}
              placeholder='Search'
              isOpen={isSearching}
              onClose={isSearching ? () => setIsSearching(false) : undefined}
            />
          )}
          <nav className='site-nav' aria-label='Site'>
            <Link to='/' hash='contents' activeProps={{}}>
              Contents
            </Link>
            {config.parts.developers ? (
              <Link to='/developers/$slug' params={{ slug: firstDeveloperPage(data) }}>
                Developers
              </Link>
            ) : null}
            {config.parts.changelog ? <Link to='/changelog'>Changelog</Link> : null}
            {config.parts.contact ? <Link to='/contact'>Contact</Link> : null}
            {isHome ? null : (
              <button
                type='button'
                className='icon-button only-small'
                aria-label='Search'
                onClick={() => setIsSearching(true)}
              >
                <Icon name='search' />
              </button>
            )}
            <ThemeButton />
            <a
              href='/#contents'
              className='icon-button only-small !inline-grid min-[56.01rem]:!hidden'
              aria-label='Contents'
            >
              <Icon name='menu' />
            </a>
          </nav>
        </div>
      </header>
      <main id='main' tabIndex={-1} className='outline-none'>
        {children}
      </main>
      <Footer data={data} />
    </>
  );
}

const firstDeveloperPage = (data: ShellData) =>
  data.contents.find((section) => section.kind === 'developer')?.articles[0]?.slug ??
  'overview';

export function Footer({ data }: { data: ShellData }) {
  return (
    <footer className='site-footer'>
      <div className='site-footer-in'>
        <div>
          <p>
            {config.parts.contact
              ? `A person answers within ${config.support.reply}. ${config.support.hours}.`
              : config.description}
          </p>
          <nav aria-label='Footer'>
            {config.parts.contact ? <Link to='/contact'>Contact us</Link> : null}
            <a href='/#contents'>All articles</a>
            {config.parts.developers ? (
              <Link to='/developers/$slug' params={{ slug: firstDeveloperPage(data) }}>
                Developer guide
              </Link>
            ) : null}
            {config.parts.changelog ? (
              <>
                <Link to='/changelog'>Changelog</Link>
                <a href='/changelog/feed.xml'>RSS</a>
              </>
            ) : null}
            {config.links.footer.map((link: { label: string; href: string }) => (
              <a key={link.href} href={link.href}>
                {link.label}
              </a>
            ))}
            {config.parts.demo ? <a href='/demo'>See the studio</a> : null}
          </nav>
        </div>
        <a href='https://layerwise.app' target='_blank' rel='noreferrer'>
          <img
            className='badge-light'
            src='https://layerwise.app/powered-by.png'
            width={174}
            height={28}
            loading='lazy'
            alt='Powered by Layerwise'
          />
          <img
            className='badge-dark'
            src='https://layerwise.app/powered-by-dark.png'
            width={174}
            height={28}
            loading='lazy'
            alt='Powered by Layerwise'
          />
        </a>
      </div>
    </footer>
  );
}
