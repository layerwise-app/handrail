import { useState } from 'react';
import { config } from '~/handrail.config';
import { longDate } from '~/lib/dates';
import type { Role } from '~/studio/types';
import { copyText } from '../reader/Guide';
import { useChange, useOp, Waiting } from './context';

export function PeopleScreen({ me }: { me: string }) {
  const team = useOp('listPeople');
  const { run, isBusy } = useChange();
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<Role>('writer');
  const [invited, setInvited] = useState<{ email: string; link: string; emailed: boolean } | null>(null);
  const [isCopied, setIsCopied] = useState(false);
  return (
    <>
      <header className='st-head'>
        <div>
          <h1>People</h1>
          <p>
            Writers work on articles, search words, and feedback. Owners also manage people and settings. Nobody can
            sign up without an invitation.
          </p>
        </div>
      </header>
      <form
        className='st-invite'
        onSubmit={(event) => {
          event.preventDefault();
          void run('invitePerson', { email, role }).then((result) => {
            if (!result.ok) return;
            setInvited({ email, ...result.value });
            setIsCopied(false);
            setEmail('');
          });
        }}
      >
        <label className='field'>
          <span>Email address</span>
          <input className='input' type='email' required value={email} onChange={(event) => setEmail(event.target.value)} />
        </label>
        <label className='field'>
          <span>Role</span>
          <select className='input' value={role} onChange={(event) => setRole(event.target.value as Role)}>
            <option value='writer'>Writer</option>
            <option value='owner'>Owner</option>
          </select>
        </label>
        <button className='button primary' disabled={isBusy}>
          {isBusy ? 'Sending…' : 'Invite'}
        </button>
      </form>
      {invited ? (
        <div className='ed-alert' role='status'>
          <p>
            <strong>
              {invited.emailed ? `Invitation sent to ${invited.email}.` : `The email to ${invited.email} didn’t go out.`}
            </strong>{' '}
            {invited.emailed ? 'You can also send the link yourself.' : 'Send them this link instead.'} It works once,
            for {config.limits.inviteDays} days.
          </p>
          <div>
            <button type='button' className='button small' onClick={() => void copyText(invited.link).then(() => setIsCopied(true))}>
              {isCopied ? 'Copied' : 'Copy the link'}
            </button>
          </div>
        </div>
      ) : null}
      {!team.data ? (
        <Waiting query={team} rows={4} />
      ) : (
        <>
          <section className='st-section'>
            <h2>Team</h2>
            <ul className='st-people'>
              {team.data.people.map((person) => (
                <Person key={person.id} person={person} isMe={person.email === me} />
              ))}
            </ul>
          </section>
          {team.data.invites.length ? (
            <section className='st-section'>
              <h2>Invited</h2>
              <ul className='st-people'>
                {team.data.invites.map((item) => (
                  <li key={item.id}>
                    <span>
                      <strong>{item.email}</strong>
                      <span className='quiet'>
                        {item.isExpired ? 'Expired' : `Until ${longDate(item.expiresAt)}`}, as {item.role === 'owner' ? 'an owner' : 'a writer'}
                      </span>
                    </span>
                    <button
                      type='button'
                      className='button small quiet'
                      disabled={isBusy}
                      onClick={() => void run('revokeInvite', { id: item.id }, 'The invitation no longer works')}
                    >
                      Cancel the invitation
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}
        </>
      )}
    </>
  );
}

function Person({
  person,
  isMe
}: {
  person: { id: string; name: string; email: string; role: Role; joinedAt: number };
  isMe: boolean;
}) {
  const { run, isBusy } = useChange();
  const [isSure, setIsSure] = useState(false);
  return (
    <li>
      <span>
        <strong>
          {person.name || person.email}
          {isMe ? ' (you)' : ''}
        </strong>
        <span className='quiet'>
          {person.email}, since {longDate(person.joinedAt)}
        </span>
      </span>
      {isMe ? (
        <span className='quiet'>{person.role === 'owner' ? 'Owner' : 'Writer'}</span>
      ) : (
        <span className='ed-row'>
          <select
            className='input small'
            aria-label={`Role of ${person.name || person.email}`}
            value={person.role}
            disabled={isBusy}
            onChange={(event) => void run('setRole', { id: person.id, role: event.target.value as Role }, 'Role changed')}
          >
            <option value='writer'>Writer</option>
            <option value='owner'>Owner</option>
          </select>
          <button
            type='button'
            className='button small quiet'
            disabled={isBusy}
            onClick={() =>
              isSure ? void run('removePerson', { id: person.id }, 'Removed, and signed out') : setIsSure(true)
            }
          >
            {isSure ? 'Yes, remove' : 'Remove'}
          </button>
        </span>
      )}
    </li>
  );
}
