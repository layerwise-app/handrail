import { useMutation } from '@tanstack/react-query';
import { createFileRoute, Link, useNavigate } from '@tanstack/react-router';
import { useState } from 'react';
import { AuthPage, FormError } from '~/components/AuthPage';
import { config } from '~/handrail.config';
import { authClient } from '~/lib/auth-client';
import { joinTeam, readInvite } from '~/lib/auth.functions';
import { seo } from '~/utils/seo';

export const Route = createFileRoute('/invite/$token')({
  loader: ({ params }) => readInvite({ data: { token: params.token } }),
  headers: () => ({ 'cache-control': 'private, no-store', 'x-robots-tag': 'noindex' }),
  head: () => {
    const base = seo({ title: `Join the team | ${config.siteName}`, noindex: true });
    return { ...base, meta: [...base.meta, { name: 'referrer', content: 'no-referrer' }] };
  },
  component: Invite
});

function Invite() {
  const invite = Route.useLoaderData();
  const { token } = Route.useParams();
  const navigate = useNavigate();
  const [name, setName] = useState('');
  const [password, setPassword] = useState('');
  const join = useMutation({
    mutationFn: async () => {
      const { email, error } = await joinTeam({ data: { token, name, password } });
      if (!email) throw new Error(error ?? 'Something went wrong. Try again.');
      const result = await authClient.signIn.email({ email, password });
      return navigate({ to: result.error ? '/sign-in' : '/dashboard' });
    }
  });

  if (!invite)
    return (
      <AuthPage
        title='This invitation doesn’t work'
        intro={`It was used already, or it’s more than ${config.limits.inviteDays} days old. Ask an owner of the team for a new one.`}
      >
        <Link to='/sign-in' className='button'>
          Sign in instead
        </Link>
      </AuthPage>
    );
  return (
    <AuthPage
      title='Join the team'
      intro={
        <>
          You’ll help write {config.siteName} as {invite.role === 'owner' ? 'an owner' : 'a writer'}, with{' '}
          <strong>{invite.email}</strong>.
        </>
      }
    >
      <form
        onSubmit={(event) => {
          event.preventDefault();
          join.mutate();
        }}
      >
        <input type='hidden' name='username' autoComplete='username' value={invite.email} readOnly />
        <label className='field'>
          <span>Your name</span>
          <small>Your team sees it next to what you write</small>
          <input
            className='input'
            autoComplete='name'
            required
            maxLength={80}
            value={name}
            onChange={(event) => setName(event.target.value)}
          />
        </label>
        <label className='field'>
          <span>Password</span>
          <small>8 or more characters. You can also sign in with a code by email.</small>
          <input
            className='input'
            type='password'
            autoComplete='new-password'
            minLength={8}
            required
            value={password}
            onChange={(event) => setPassword(event.target.value)}
          />
        </label>
        <FormError error={join.error} />
        <button className='button primary' disabled={join.isPending}>
          {join.isPending ? 'Joining…' : 'Join'}
        </button>
      </form>
    </AuthPage>
  );
}
