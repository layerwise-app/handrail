import { useMutation } from '@tanstack/react-query';
import { createFileRoute, Link } from '@tanstack/react-router';
import { useState } from 'react';
import { AuthPage, CodeField, FormError } from '~/components/AuthPage';
import { config } from '~/handrail.config';
import { track } from '~/lib/analytics';
import { authClient } from '~/lib/auth-client';
import { seo } from '~/utils/seo';

export const Route = createFileRoute('/forgot-password')({
  head: () => seo({ title: `Reset your password | ${config.siteName}`, noindex: true }),
  component: ForgotPasswordPage
});

function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const [otp, setOtp] = useState('');
  const [password, setPassword] = useState('');

  const request = useMutation({
    mutationFn: async () => {
      const { error } = await authClient.emailOtp.requestPasswordReset({ email });
      if (error) throw new Error('The code couldn’t be sent. Wait a few minutes, then try again.');
    }
  });
  const reset = useMutation({
    mutationFn: async () => {
      const { error } = await authClient.emailOtp.resetPassword({ email, otp, password });
      if (error) throw new Error('That code isn’t right, or it’s too old. Send a new one.');
      track('password_reset_completed');
    }
  });

  if (reset.isSuccess)
    return (
      <AuthPage title='Password changed' intro='Sign in with the new one.'>
        <Link to='/sign-in' className='button primary'>
          Sign in
        </Link>
      </AuthPage>
    );
  if (request.isSuccess)
    return (
      <AuthPage
        title='Choose a new password'
        intro={
          <>
            If <strong>{email}</strong> is on the team, a 6-digit code is on its way.
          </>
        }
      >
        <form
          onSubmit={(event) => {
            event.preventDefault();
            reset.mutate();
          }}
        >
          <CodeField
            value={otp}
            onChange={(value) => {
              setOtp(value);
              reset.reset();
            }}
          />
          <label className='field'>
            <span>New password</span>
            <small>8 or more characters</small>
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
          <FormError error={reset.error} />
          <button className='button primary' disabled={otp.length < 6 || reset.isPending}>
            {reset.isPending ? 'Saving…' : 'Save the password'}
          </button>
        </form>
        <p className='auth-links'>
          <button
            type='button'
            className='link'
            onClick={() => {
              request.reset();
              reset.reset();
              setOtp('');
            }}
          >
            Send a new code
          </button>
        </p>
      </AuthPage>
    );
  return (
    <AuthPage title='Reset your password' intro='We’ll email you a 6-digit code.'>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          request.mutate();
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
            onChange={(event) => setEmail(event.target.value)}
          />
        </label>
        <FormError error={request.error} />
        <button className='button primary' disabled={request.isPending}>
          {request.isPending ? 'Sending…' : 'Email me a code'}
        </button>
      </form>
      <p className='auth-links'>
        <Link to='/sign-in' className='link'>
          Back to sign in
        </Link>
      </p>
    </AuthPage>
  );
}
