import { useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { config } from '~/handrail.config';
import type { Role } from '~/studio/types';
import { Icon, Mark } from '../Icon';
import { ThemeButton } from '../reader/Shell';
import { ArticleScreen } from './Article';
import { ChangeScreen, ChangesScreen } from './Changes';
import { StudioProvider, useOp, type Call } from './context';
import { FeedbackScreen } from './Feedback';
import { FilesScreen } from './Files';
import { GapsScreen } from './Gaps';
import { PeopleScreen } from './People';
import { SettingsScreen } from './Settings';
import { StudioLink } from './StudioLink';
import { TreeScreen } from './Tree';
import { WordsScreen } from './Words';

type Me = { name: string; email: string; role: Role };

/** The screens, by the first word after /dashboard or /demo. */
const screens = [
  { path: '', name: 'Articles' },
  { path: 'gaps', name: 'Gaps', count: 'gaps' },
  { path: 'feedback', name: 'Feedback', count: 'feedback' },
  { path: 'words', name: 'Search words' },
  { path: 'changelog', name: 'Changelog', isOn: config.parts.changelog },
  { path: 'files', name: 'Import and export' },
  { path: 'people', name: 'People', isOwners: true },
  { path: 'settings', name: 'Settings', isOwners: true }
] as const;

export function StudioApp({
  base,
  path,
  me,
  call,
  onSignOut
}: {
  base: '/dashboard' | '/demo';
  /** What follows the base, such as `articles/…`. */
  path: string;
  me: Me;
  call: Call;
  onSignOut?: () => void;
}) {
  const [notice, setNotice] = useState('');
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const notify = useCallback((message: string) => {
    setNotice(message);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setNotice(''), 6000);
  }, []);
  const value = useMemo(
    () => ({ base, isDemo: base === '/demo', call, notify }),
    [base, call, notify]
  );
  return (
    <StudioProvider value={value}>
      <Frame path={path} me={me} onSignOut={onSignOut} />
      <p className='st-notice' role='status' data-on={Boolean(notice) || undefined}>
        {notice}
      </p>
    </StudioProvider>
  );
}

function Frame({ path, me, onSignOut }: { path: string; me: Me; onSignOut?: () => void }) {
  const overview = useOp('overview');
  const client = useQueryClient();
  const [isOpen, setIsOpen] = useState(false);
  const [first = '', id] = path.split('/');
  const current = first === 'articles' ? '' : first;
  const isDemo = !onSignOut;
  useEffect(() => {
    setIsOpen(false);
    window.scrollTo(0, 0);
    // Counts in the menu follow what was just done.
    void client.invalidateQueries({ predicate: (query) => query.queryKey[1] === 'overview' });
  }, [path, client]);
  const visible = screens.filter(
    (screen) => !('isOwners' in screen && me.role !== 'owner') && !('isOn' in screen && !screen.isOn)
  );
  const screen = visible.find((item) => item.path === current);
  return (
    <div className='studio'>
      <a className='skip' href='#main'>
        Skip to the page
      </a>
      <aside className='st-nav' data-open={isOpen || undefined}>
        <div className='st-nav-top'>
          <a href='/' className='wordmark' title='Open the help center'>
            <Mark />
            {config.siteName}
          </a>
          <button
            type='button'
            className='icon-button st-menu'
            aria-label={isOpen ? 'Close the menu' : 'Open the menu'}
            aria-expanded={isOpen}
            onClick={() => setIsOpen(!isOpen)}
          >
            <Icon name={isOpen ? 'close' : 'menu'} />
          </button>
        </div>
        <div className='st-nav-body'>
          <nav aria-label='Studio'>
            <ul>
              {visible.map((item) => {
                const count = 'count' in item ? overview.data?.counts[item.count] : 0;
                return (
                  <li key={item.path}>
                    <StudioLink to={item.path} isCurrent={item.path === current}>
                      {item.name}
                      {count ? <span className='st-count'>{count}</span> : null}
                    </StudioLink>
                  </li>
                );
              })}
            </ul>
          </nav>
          <div className='st-nav-foot'>
            <p>
              <strong>{me.name}</strong>
              <span className='quiet'>{me.role === 'owner' ? 'Owner' : 'Writer'}</span>
            </p>
            <div className='ed-row'>
              {onSignOut ? (
                <button type='button' className='link' onClick={onSignOut}>
                  Sign out
                </button>
              ) : (
                <a className='link' href='/'>
                  Leave the demo
                </a>
              )}
              <ThemeButton />
            </div>
            <a className='st-powered' href='https://layerwise.app' target='_blank' rel='noreferrer'>
              Powered by Layerwise
            </a>
          </div>
        </div>
      </aside>
      <main id='main' className='st-main' tabIndex={-1}>
        {isDemo ? (
          <p className='st-demo'>
            <strong>This is the studio, with sample data.</strong> Look around and try the editor. Nothing you do is
            saved.
          </p>
        ) : null}
        {!screen ? (
          <div className='st-empty'>
            <h1>Nothing here</h1>
            <p>
              This screen doesn’t exist, or only owners can open it.{' '}
              <StudioLink to='' className='link'>
                Back to Articles
              </StudioLink>
            </p>
          </div>
        ) : first === 'articles' && id ? (
          <ArticleScreen id={id} />
        ) : current === '' ? (
          <TreeScreen />
        ) : current === 'gaps' ? (
          <GapsScreen />
        ) : current === 'feedback' ? (
          <FeedbackScreen />
        ) : current === 'words' ? (
          <WordsScreen />
        ) : current === 'changelog' ? (
          id ? (
            <ChangeScreen id={id} />
          ) : (
            <ChangesScreen />
          )
        ) : current === 'files' ? (
          <FilesScreen />
        ) : current === 'people' ? (
          <PeopleScreen me={me.email} />
        ) : (
          <SettingsScreen />
        )}
      </main>
    </div>
  );
}
