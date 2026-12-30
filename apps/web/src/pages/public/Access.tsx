import { useState } from 'react';
import { tr } from '../../i18n';
export function Factor({ active }: { active: boolean }) {
  const [secret, setSecret] = useState(''),
    qc = useQueryClient();
  const setup = useMutation({
    mutationFn: (data: Record<string, string>) =>
      api<{ secret?: string }>('/auth/factor', 'POST', data),
    onSuccess: (r) => {
      setSecret(r.secret ?? '');
      void qc.invalidateQueries();
    },
  });
  return (
    <section>
      <h2>Authenticator</h2>
      {active ? (
        <p>Two-step sign-in enabled.</p>
      ) : (
        <form onSubmit={(e) => setup.mutate(values(e))}>
          <Field name="password" label="Current password" type="password" />
          {secret && (
            <>
              <p>
                Enter this private setup key in your authenticator (time-based,
                30 seconds).
              </p>
              <code>{secret}</code>
              <Field name="code" label="Six-digit code" maxLength={6} />
            </>
          )}
          <button disabled={setup.isPending}>
            {secret ? 'Confirm code' : 'Set up authenticator'}
          </button>
          <Info error={setup.error} />
        </form>
      )}
    </section>
  );
}
import { Link, useNavigate } from 'react-router-dom';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api, type User } from '../../api/client';
import { Field, values, Info } from '../../components/common';
import { AccessArtwork } from '../../components/AccessArtwork';
import { WalletLogin } from '../../components/Wallet';
import { advanced } from '../simple/mode';
export function Access({ register = false }: { register?: boolean }) {
  const go = useNavigate(),
    qc = useQueryClient();
  const login = useMutation({
    mutationFn: (data: Record<string, string>) =>
      api<{ user: User }>(
        register ? '/auth/register' : '/auth/login',
        'POST',
        data,
      ),
    onSuccess: (r) => {
      qc.clear();
      sessionStorage.removeItem('pass');
      sessionStorage.removeItem('visitDraft');
      qc.setQueryData(['/auth/me'], r);
      go('/desk');
    },
  });
  return (
    <div className="access-layout">
      <div
        className={`access-art ${register ? 'enrollment-art' : 'signin-art'}`}
      >
        <AccessArtwork register={register} />
        <div className="auth-caption">
          <p className="eyebrow">
            {register ? 'Patient enrollment' : 'Secure access'}
          </p>
          <h2>
            {register ? 'Your first visit starts here.' : 'Welcome back.'}
          </h2>
          <p>
            {register
              ? 'Create an account to request your first outpatient token.'
              : 'Sign in to return to your outpatient desk.'}
          </p>
        </div>
      </div>
      <section className="access-form">
        <p className="eyebrow">
          <span className="dot" /> {register ? 'New patient' : 'Account access'}
        </p>
        <h1>{tr(register ? 'Patient registration' : 'Sign in')}</h1>
        <form
          onSubmit={(e) => {
            const data = values(e);
            if (!data.code) delete data.code;
            login.mutate(data);
          }}
        >
          {register ? (
            <>
              <Field
                name="displayName"
                label="Display name"
                maxLength={100}
                autoComplete="name"
              />
              <Field
                name="email"
                label="Email"
                type="email"
                maxLength={254}
                autoComplete="username"
              />
            </>
          ) : (
            <Field
              name="identifier"
              label="Email or phone"
              maxLength={254}
              autoComplete="username"
            />
          )}
          <Field
            name="password"
            label={register ? 'Password (at least 10 characters)' : 'Password'}
            type="password"
            minLength={register ? 10 : undefined}
            maxLength={128}
            autoComplete={register ? 'new-password' : 'current-password'}
          />
          {!register && (
            <details>
              <summary>{tr('Use an authenticator code')}</summary>
              <Field
                label="Authenticator code (if enabled)"
                name="code"
                required={false}
                maxLength={6}
                autoComplete="one-time-code"
              />
            </details>
          )}
          <button disabled={login.isPending}>
            {login.isPending
              ? register
                ? 'Creating account…'
                : 'Signing in…'
              : tr(register ? 'Create account' : 'Sign in')}
          </button>
          <Info error={login.error} />
        </form>
        {advanced && !register && <WalletLogin />}
        <p>
          {tr(register ? 'Already registered?' : 'New patient?')}{' '}
          <Link to={register ? '/login' : '/register'}>
            {tr(register ? 'Sign in' : 'Create account')}
          </Link>
        </p>
      </section>
    </div>
  );
}
