import { Link, useNavigate } from 'react-router-dom';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api, type User } from '../../api/client';
import { Field, values, Info } from '../../components/common';
export function Landing() {
  return (
    <>
      <p className="eyebrow">Outpatient services</p>
      <h1>Your visit, one token at a time.</h1>
      <p>
        Request a token, see how many people are ahead of you, and follow your
        department’s queue.
      </p>
      <section>
        <h2>Outpatient desk</h2>
        <Link className="button" to="/login">
          Sign in
        </Link>{' '}
        <Link to="/register">Create patient account</Link>
      </section>
      <h2>How verification works</h2>
      <p>
        PostgreSQL manages the queue. Blockchain commitments make its history
        verifiable; they do not shorten waiting times.
      </p>
    </>
  );
}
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
    <>
      <p className="eyebrow">Secure access</p>
      <h1>{register ? 'Patient registration' : 'Sign in'}</h1>
      <form className="panel" onSubmit={(e) => login.mutate(values(e))}>
        {register ? (
          <>
            <Field name="displayName" label="Display name" />
            <Field name="email" label="Email" type="email" />
          </>
        ) : (
          <Field name="identifier" label="Email or phone" />
        )}
        <Field
          name="password"
          label={register ? 'Password (at least 10 characters)' : 'Password'}
          type="password"
        />
        <button disabled={login.isPending}>
          {register ? 'Create account' : 'Sign in'}
        </button>
        <Info error={login.error} />
      </form>
    </>
  );
}
