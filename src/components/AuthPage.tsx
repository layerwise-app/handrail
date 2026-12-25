import type { ReactNode } from 'react';
import { config } from '~/handrail.config';
import { Mark } from './Icon';

/** The frame around sign-in, invitations, and password resets. */
export function AuthPage({ title, intro, children }: { title: string; intro?: ReactNode; children: ReactNode }) {
  return (
    <div className='auth'>
      <a href='/' className='wordmark'>
        <Mark />
        {config.siteName}
      </a>
      <main>
        <h1>{title}</h1>
        {intro ? <p className='auth-intro'>{intro}</p> : null}
        {children}
      </main>
      <p className='auth-foot'>
        <a href='https://layerwise.app' target='_blank' rel='noreferrer'>
          Powered by Layerwise
        </a>
      </p>
    </div>
  );
}

/** 6 digits in 1 field, so pasting and autofill from a message just work. */
export function CodeField({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  return (
    <label className='field'>
      <span>6-digit code</span>
      <input
        className='input auth-code'
        inputMode='numeric'
        autoComplete='one-time-code'
        pattern='\d{6}'
        maxLength={6}
        required
        autoFocus
        value={value}
        onChange={(event) => onChange(event.target.value.replace(/\D/g, ''))}
      />
    </label>
  );
}

export const FormError = ({ error }: { error: Error | null }) =>
  error ? (
    <p className='error' role='alert'>
      {error.message}
    </p>
  ) : null;
