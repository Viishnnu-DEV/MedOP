import { useState } from 'react';
import { useRead, useWrite, type User } from '../../api/client';
import { Info, Field, values } from '../../components/common';
type Row = {
  id: string;
  name?: string;
  displayName?: string;
  role?: string;
  isActive: boolean;
  tokenIssuanceOpen?: boolean;
};
export function Management({ user }: { user: User }) {
  const [kind, setKind] = useState(
      user.role === 'ADMIN' ? 'hospitals' : 'departments',
    ),
    [id, setId] = useState('');
  const path = `/admin/${kind}`,
    q = useRead<Row[]>(path),
    write = useWrite();
  return (
    <section id="configuration"><p className="section-kicker">Administration</p>
      <h2>Configuration</h2>
      <label>
        Manage
        <select
          value={kind}
          onChange={(e) => {
            setKind(e.target.value);
            setId('');
          }}
        >
          {(user.role === 'ADMIN'
            ? ['hospitals', 'departments', 'staff']
            : ['departments']
          ).map((k) => (
            <option key={k}>{k}</option>
          ))}
        </select>
      </label>
      <Info pending={q.isPending} error={q.error} />
      <label>
        Record
        <select value={id} onChange={(e) => setId(e.target.value)}>
          <option value="">Create new</option>
          {q.data?.map((r) => (
            <option key={r.id} value={r.id}>
              {r.name ?? r.displayName} · {r.isActive ? 'Active' : 'Inactive'}
            </option>
          ))}
        </select>
      </label>
      <form
        key={kind + id}
        onSubmit={(e) => {
          const f = values(e),
            data: Record<string, unknown> = {};
          for (const [k, v] of Object.entries(f)) {
            if (!v) continue;
            data[k] = ['avgConsultMinutes', 'maxTokensPerDay'].includes(k)
              ? Number(v)
              : ['isActive', 'tokenIssuanceOpen', 'allowRequeue'].includes(k)
                ? v === 'true'
                : k === 'departmentIds'
                  ? v.split(',').map((s) => s.trim())
                  : v;
          }
          write.mutate({
            path: id ? `${path}/${id}` : path,
            method: id ? 'PATCH' : 'POST',
            data,
          });
        }}
      >
        {kind === 'staff' ? (
          <>
            <Field name="displayName" label="Display name" required={!id} />
            <Field name="email" label="Email" type="email" required={!id} />
            <Field
              name="password"
              label="Password"
              type="password"
              required={!id}
            />
            <label>
              Role
              <select name="role" required={!id}>
                <option value="">Select role</option>
                {[
                  'RECEPTIONIST',
                  'DOCTOR',
                  'QUEUE_MANAGER',
                  'ADMIN',
                  'AUDITOR',
                ].map((r) => (
                  <option key={r}>{r}</option>
                ))}
              </select>
            </label>
            <Field
              name="departmentIds"
              label="Assigned department IDs (comma-separated)"
              required={false}
            />
          </>
        ) : (
          <>
            <Field name="name" label="Name" required={!id} />
            {kind === 'hospitals' ? (
              <Field name="address" label="Address" required={!id} />
            ) : (
              <>
                <Field name="code" label="Department code" required={!id} />
                <Field
                  name="avgConsultMinutes"
                  label="Default consultation minutes"
                  type="number"
                  required={false}
                />
                <Field
                  name="maxTokensPerDay"
                  label="Daily cap"
                  type="number"
                  required={false}
                />
              </>
            )}
          </>
        )}
        {(kind === 'departments'
          ? ['tokenIssuanceOpen', 'allowRequeue', 'isActive']
          : ['isActive']
        ).map((k) => (
          <label key={k}>
            {k}
            <select name={k}>
              <option value="">Keep current or default</option>
              <option value="true">Yes</option>
              <option value="false">No</option>
            </select>
          </label>
        ))}
        <button disabled={write.isPending}>
          {id ? 'Save changes' : 'Create record'}
        </button>
      </form>
      {id && (
        <button
          disabled={write.isPending}
          onClick={() =>
            write.mutate({ path: `${path}/${id}`, method: 'DELETE' })
          }
        >
          Deactivate record
        </button>
      )}
      <Info error={write.error} />
      {write.isSuccess && <p role="status">Changes saved.</p>}
    </section>
  );
}
