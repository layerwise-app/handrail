import { useMutation } from '@tanstack/react-query';
import { createFileRoute, Link, redirect, useNavigate } from '@tanstack/react-router';
import { useState } from 'react';
import { AuthPage, FormError } from '~/components/AuthPage';
import { config } from '~/handrail.config';
import { track } from '~/lib/analytics';
import { authClient } from '~/lib/auth-client';
import { getMe } from '~/lib/auth.functions';
import { seo } from '~/utils/seo';

export const Route = createFileRoute('/sign-in')({
  beforeLoad: async () => {
    if (await getMe()) throw redirect({ to: '/dashboard' });
  },
  head: () => seo({ title: `Sign in | ${config.siteName}`, noindex: true }),
  component: SignInPage
});

function SignInPage() {
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [withPassword, setWithPassword] = useState(false);

  const signIn = useMutation({
    mutationFn: async () => {
      if (withPassword) {
        const { error } = await authClient.signIn.email({ email, password });
        if (error)
          throw new Error(
            error.status === 429
              ? 'Too many tries. Wait a minute, then try again.'
              : 'That email and password don’t match an account on this team.'
          );
        track('login_completed', { method: 'password' });
        return navigate({ to: '/dashboard' });
      }
      const { error } = await authClient.emailOtp.sendVerificationOtp({ email, type: 'sign-in' });
      if (error)
        throw new Error(
          error.status === 429
            ? 'Too many codes. Wait a few minutes, then try again.'
            : 'The code couldn’t be sent. Try again in a minute.'
        );
      return navigate({ to: '/sign-in/otp', search: { email } });
    }
  });

  return (
    <AuthPage title='Sign in' intro='For the team that writes these articles. Readers don’t need an account.'>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          signIn.mutate();
        }}
      >
        <label className='field'>
          <span>Email address</span>
          <input
            className='input'
            type='email'
            autoComplete='email'
            required
            value={email}
            onChange={(event) => {
              setEmail(event.target.value);
              signIn.reset();
            }}
          />
        </label>
        {withPassword ? (
          <label className='field'>
            <span>Password</span>
            <input
              className='input'
              type='password'
              autoComplete='current-password'
              required
              autoFocus
              value={password}
              onChange={(event) => {
                setPassword(event.target.value);
                signIn.reset();
              }}
            />
          </label>
        ) : null}
        <FormError error={signIn.error} />
        <button className='button primary' disabled={signIn.isPending}>
          {signIn.isPending
            ? withPassword
              ? 'Signing in…'
              : 'Sending…'
            : withPassword
              ? 'Sign in'
              : 'Email me a code'}
        </button>
      </form>
      <p className='auth-links'>
        <button
          type='button'
          className='link js-only'
          onClick={() => {
            setWithPassword(!withPassword);
            signIn.reset();
          }}
        >
          {withPassword ? 'Email me a code instead' : 'Use my password'}
        </button>
        {withPassword ? (
          <Link to='/forgot-password' className='link'>
            I forgot my password
          </Link>
        ) : null}
      </p>
    </AuthPage>
  );
}
