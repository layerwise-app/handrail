import { useMutation } from '@tanstack/react-query';
import { createFileRoute, Link, redirect, useNavigate } from '@tanstack/react-router';
import { useState } from 'react';
import { AuthPage, CodeField, FormError } from '~/components/AuthPage';
import { config } from '~/handrail.config';
import { track } from '~/lib/analytics';
import { authClient } from '~/lib/auth-client';
import { seo } from '~/utils/seo';

export const Route = createFileRoute('/sign-in_/otp')({
  validateSearch: (search: Record<string, unknown>) => ({
    email: typeof search.email === 'string' ? search.email.trim() : ''
  }),
  beforeLoad: ({ search }) => {
    if (!search.email) throw redirect({ to: '/sign-in' });
  },
  head: () => seo({ title: `Check your email | ${config.siteName}`, noindex: true }),
  component: EmailOtpPage
});

function EmailOtpPage() {
  const navigate = useNavigate();
  const { email } = Route.useSearch();
  const [otp, setOtp] = useState('');

  const verify = useMutation({
    mutationFn: async () => {
      const { error } = await authClient.signIn.emailOtp({ email, otp });
      if (error)
        throw new Error('That code isn’t right, or it’s too old. Check the newest email, or send a new code.');
      track('login_completed', { method: 'email_code' });
      return navigate({ to: '/dashboard' });
    }
  });
  const resend = useMutation({
    mutationFn: async () => {
      const { error } = await authClient.emailOtp.sendVerificationOtp({ email, type: 'sign-in' });
      if (error) throw new Error('A new code couldn’t be sent. Wait a few minutes, then try again.');
    }
  });

  return (
    <AuthPage
      title='Check your email'
      intro={
        <>
          If <strong>{email}</strong> is on the team, a 6-digit code is on its way.
        </>
      }
    >
      <form
        onSubmit={(event) => {
          event.preventDefault();
          verify.mutate();
        }}
      >
        <CodeField
          value={otp}
          onChange={(value) => {
            setOtp(value);
            verify.reset();
          }}
        />
        <FormError error={verify.error ?? resend.error} />
        <button className='button primary' disabled={otp.length < 6 || verify.isPending}>
          {verify.isPending ? 'Checking…' : 'Sign in'}
        </button>
      </form>
      <p className='auth-links'>
        <button type='button' className='link' disabled={resend.isPending} onClick={() => resend.mutate()}>
          {resend.isPending ? 'Sending…' : resend.isSuccess ? 'New code sent' : 'Send a new code'}
        </button>
        <Link to='/sign-in' className='link'>
          Use another address
        </Link>
      </p>
    </AuthPage>
  );
}
