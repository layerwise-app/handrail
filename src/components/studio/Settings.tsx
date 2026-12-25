import { config } from '~/handrail.config';
import { useOp, Waiting } from './context';

const partNames = {
  developers: 'Developer guide',
  changelog: 'Changelog',
  contact: 'Contact form',
  demo: 'Public demo of the studio'
};

export function SettingsScreen() {
  const settings = useOp('getSettings');
  const swatches = [
    ['Paper', 'paper'],
    ['Ink', 'ink'],
    ['Signal', 'signal']
  ] as const;
  return (
    <>
      <header className='st-head'>
        <div>
          <h1>Settings</h1>
          <p>
            These come from 1 file, <code>src/handrail.config.ts</code>. Change it there and publish the site again.
          </p>
        </div>
      </header>
      <dl className='st-settings'>
        <div>
          <dt>Name</dt>
          <dd>
            {config.siteName}, for {config.product}
          </dd>
        </div>
        <div>
          <dt>Owners</dt>
          <dd>{settings.data?.ownerEmails.join(', ') ?? '…'}</dd>
        </div>
        <div>
          <dt>Messages go to</dt>
          <dd>{settings.data?.messageEmails.length ? settings.data.messageEmails.join(', ') : 'Every owner above'}</dd>
        </div>
        <div>
          <dt>Emails today</dt>
          <dd>
            {settings.data ? (
              `${settings.data.emailsToday} of ${config.limits.emailsPerDay}. Messages are saved even after the limit.`
            ) : settings.isError ? (
              <Waiting query={settings} />
            ) : (
              'Counting…'
            )}
          </dd>
        </div>
        <div>
          <dt>Parts</dt>
          <dd>
            <ul>
              {(Object.keys(partNames) as (keyof typeof partNames)[]).map((part) => (
                <li key={part}>
                  <span className={`tag ${config.parts[part] ? 'on' : 'dashed'}`}>{config.parts[part] ? 'On' : 'Off'}</span>{' '}
                  {partNames[part]}
                </li>
              ))}
            </ul>
          </dd>
        </div>
        <div>
          <dt>Colors</dt>
          <dd className='st-swatches'>
            {swatches.map(([name, key]) => (
              <span key={key}>
                <i style={{ background: config.colors.light[key] }} />
                <i style={{ background: config.colors.dark[key] }} />
                {name}
              </span>
            ))}
          </dd>
        </div>
        <div>
          <dt>Limits</dt>
          <dd>
            1 visitor can send {config.limits.messagesPerHour} messages and {config.limits.feedbackPerHour} votes an
            hour. Invitations last {config.limits.inviteDays} days. Pictures can be{' '}
            {config.limits.pictureBytes / 1024 / 1024} MB.
          </dd>
        </div>
      </dl>
    </>
  );
}
