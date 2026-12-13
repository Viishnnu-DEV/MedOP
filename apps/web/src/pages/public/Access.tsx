import { Link, useNavigate } from 'react-router-dom';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api, type User } from '../../api/client';
import { Field, values, Info } from '../../components/common';
import { AccessArtwork } from '../../components/AccessArtwork';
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
      qc.setQueryData(['/auth/me'], r);
      go('/desk');
    },
  });
  return (
    <div className="access-layout"><div className={`access-art ${register?'enrollment-art':'signin-art'}`}>
      <AccessArtwork register={register}/>
      <div className="auth-caption"><p className="eyebrow">{register?'Patient enrollment':'Secure access'}</p>
      <h2>{register?'Your first visit starts here.':'Welcome back.'}</h2>
      <p>{register?'Create an account to request your first outpatient token.':'Sign in to return to your outpatient desk.'}</p></div>
    </div><section className="access-form">
      <p className="eyebrow"><span className="dot"/> {register?'New patient':'Account access'}</p>
      <h1>{register ? 'Patient registration' : 'Sign in'}</h1>
      <form onSubmit={(e) => login.mutate(values(e))}>
        {register ? (
          <>
            <Field name="displayName" label="Display name" maxLength={100} autoComplete="name" />
            <Field name="email" label="Email" type="email" maxLength={254} autoComplete="username" />
          </>
        ) : (
          <Field name="identifier" label="Email or phone" maxLength={254} autoComplete="username" />
        )}
        <Field
          name="password"
          label={register ? 'Password (at least 10 characters)' : 'Password'}
          type="password"
          minLength={register?10:undefined}
          maxLength={128}
          autoComplete={register?'new-password':'current-password'}
        />
        <button disabled={login.isPending}>
          {login.isPending?(register?'Creating account…':'Signing in…'):register ? 'Create account' : 'Sign in'}
        </button>
        <Info error={login.error} />
      </form>
      <p>{register?'Already registered?':'New patient?'} <Link to={register?'/login':'/register'}>{register?'Sign in':'Create an account'}</Link></p>
    </section></div>
  );
}
