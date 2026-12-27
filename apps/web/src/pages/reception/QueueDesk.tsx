import { StatusPill, EmptyState, Table } from '../../components/ui';
import { useState } from 'react';
import {
  api,
  useLive,
  useRead,
  useWrite,
  type User,
  type Dept,
  type Token,
} from '../../api/client';
import { Field, Info, values } from '../../components/common';
import { Verify } from './Verify';
import { Controls, Actions } from './Controls';
import { Visit } from '../Visit';
import { DeskTitle, Metric, Segments } from '../../components/Visual';
const queueViews = ['All', 'Waiting', 'In progress', 'Closed'] as const;
export function QueueDesk({ user }: { user: User }) {
  const departments = useRead<Dept[]>('/me/departments', true, true),
    [search, find] = useState(''),
    [chosen, setDept] = useState<string>(),
    [walk, setWalk] = useState(false),
    [issueError, setIssueError] = useState(''),
    [issued, setIssued] = useState<Token>();
  const dept =
    chosen ?? (departments.data?.length === 1 ? departments.data[0]!.id : '');
  const q = useRead<Token[]>(`/departments/${dept}/queue`, !!dept, true),
    report = useRead<{ total: number; counts: Record<string, number> }>(
      `/departments/${dept}/report`,
      !!dept,
      true,
    ),
    write = useWrite();
  const doctor = ['DOCTOR', 'QUEUE_MANAGER'].includes(user.role);
  const [view, setView] = useState<(typeof queueViews)[number]>('All');
  const rows = q.data?.filter(
    (t) =>
      view === 'All' ||
      (view === 'Waiting'
        ? t.status === 'WAITING'
        : view === 'In progress'
          ? ['CALLED', 'IN_CONSULTATION'].includes(t.status)
          : ['CANCELLED', 'NO_SHOW', 'COMPLETED'].includes(t.status)),
  );
  useLive(undefined, dept);
  const d = departments.data?.find((item) => item.id === dept);
  const visible = rows?.filter((t) =>
    t.tokenNumber.includes(search.trim().toUpperCase()),
  );
  return (
    <>
      <div id="operations">
        <DeskTitle
          label="Care operations"
          title="Department queue"
          detail="Choose a department to see today’s tokens and consultation activity."
          icon="queue"
        />
      </div>
      <label>
        Department
        <select
          value={dept}
          onChange={(e) => {
            setDept(e.target.value);
            setView('All');
            find('');
            setIssued(undefined);
            setIssueError('');
          }}
        >
          <option value="">Select department</option>
          {departments.data?.map((d) => (
            <option value={d.id} key={d.id}>
              {d.name}
            </option>
          ))}
        </select>
      </label>
      <Info pending={departments.isPending} error={departments.error} />
      {departments.data?.length === 0 && (
        <EmptyState kind="queue">No active departments assigned.</EmptyState>
      )}
      {dept && d && (
        <>
          <Controls key={dept} d={d} user={user} rows={q.data} />
          {user.role === 'RECEPTIONIST' && (
            <section>
              <h2>Issue token</h2>
              <label>
                Patient type
                <select
                  value={walk ? 'walk' : 'existing'}
                  onChange={(e) => setWalk(e.target.value === 'walk')}
                >
                  <option value="existing">Registered patient</option>
                  <option value="walk">Walk-in registration</option>
                </select>
              </label>
              <form
                onSubmit={async (e) => {
                  const f = values(e);
                  setIssueError('');
                  try {
                    const data = walk
                      ? { walkIn: f }
                      : {
                          patientId: (
                            await api<{ id: string }>(
                              '/patients/lookup',
                              'POST',
                              f,
                            )
                          ).id,
                        };
                    write.mutate(
                      {
                        path: '/tokens',
                        data: {
                          departmentId: dept,
                          hospitalId: user.hospitalId,
                          ...data,
                        },
                      },
                      { onSuccess: (r) => setIssued(r as Token) },
                    );
                  } catch {
                    setIssueError(
                      'Patient lookup failed. Check the hospital ID or exact contact details.',
                    );
                  }
                }}
              >
                {walk ? (
                  <>
                    <Field name="displayName" label="Display name" />
                    <Field name="email" label="Email" type="email" />
                    <Field
                      name="password"
                      label="Patient password"
                      type="password"
                    />
                  </>
                ) : (
                  <Field
                    name="identifier"
                    label="Hospital ID, exact email or phone"
                  />
                )}
                <button disabled={write.isPending}>Issue token</button>
              </form>
              {issueError && <p role="alert">{issueError}</p>}
              {issued?.departmentId === dept && (
                <>
                  <strong>{issued.tokenNumber}</strong>
                  <img src={issued.qrImage} alt="Issued token QR" />
                </>
              )}
            </section>
          )}
          <section>
            <h2>Today’s queue</h2>
            {report.data && (
              <div className="metric-grid">
                <Metric label="Issued today" value={report.data.total} />
                <Metric
                  label="Waiting"
                  value={report.data.counts.WAITING ?? 0}
                />
                <Metric
                  label="Completed"
                  value={report.data.counts.COMPLETED ?? 0}
                />
              </div>
            )}
            {doctor && (
              <button
                data-key="n"
                disabled={
                  write.isPending ||
                  d.paused ||
                  !q.data?.some((t) => t.status === 'WAITING') ||
                  !!q.error
                }
                onClick={() =>
                  write.mutate(
                    { path: `/departments/${dept}/call-next` },
                    {
                      onSuccess: () => {
                        setView('In progress');
                        find('');
                      },
                    },
                  )
                }
              >
                Call next
              </button>
            )}
            <Info pending={q.isPending} error={q.error} />
            <div aria-live="polite">
              {q.data?.length === 0 ? (
                <EmptyState kind="queue">No tokens today.</EmptyState>
              ) : (
                `${q.data?.length ?? 0} tokens today`
              )}
            </div>
            <Segments
              label="Filter department queue"
              items={queueViews}
              value={view}
              onChange={setView}
            />
            <label>
              Find token
              <input
                type="search"
                value={search}
                onChange={(e) => find(e.target.value)}
              />
            </label>
            {visible?.length === 0 && !!q.data?.length && (
              <p role="status">
                No matching tokens.{' '}
                <button
                  className="secondary"
                  onClick={() => {
                    find('');
                    setView('All');
                  }}
                >
                  Show all
                </button>
              </p>
            )}
            {visible?.map((t) => (
              <article className="queue-row" key={t.id}>
                <h3>{t.tokenNumber}</h3>
                <StatusPill status={t.status} />
                {user.role === 'DOCTOR' &&
                  ['WAITING', 'CALLED', 'IN_CONSULTATION'].includes(
                    t.status,
                  ) && (
                    <Visit
                      department={d.id}
                      number={t.tokenNumber}
                      doctorToken={t.id}
                    />
                  )}
                {doctor && ['CALLED', 'IN_CONSULTATION'].includes(t.status) && (
                  <button
                    data-key={t.status === 'CALLED' ? 's' : 'c'}
                    disabled={write.isPending}
                    onClick={() =>
                      write.mutate({
                        path: `/tokens/${t.id}/status`,
                        method: 'PATCH',
                        data: {
                          action:
                            t.status === 'CALLED'
                              ? 'IN_CONSULTATION'
                              : 'COMPLETED',
                        },
                      })
                    }
                  >
                    {t.status === 'CALLED'
                      ? 'Start consultation'
                      : 'Complete consultation'}
                  </button>
                )}
                <Actions user={user} t={t} d={d} />
                {user.role !== 'ADMIN' &&
                  (t.status === 'CALLED' ||
                    t.status === 'NO_SHOW' ||
                    (t.status === 'WAITING' && user.role !== 'DOCTOR')) && (
                    <details>
                      <summary>Record correction or exception</summary>
                      <form
                        onSubmit={(e) =>
                          write.mutate({
                            path: `/tokens/${t.id}/status`,
                            method: 'PATCH',
                            data: values(e),
                          })
                        }
                      >
                        <label>
                          Action
                          <select name="action">
                            {(t.status === 'WAITING'
                              ? ['CANCELLED']
                              : t.status === 'CALLED'
                                ? ['NO_SHOW', 'WAITING']
                                : ['WAITING']
                            ).map((s) => (
                              <option key={s}>{s}</option>
                            ))}
                          </select>
                        </label>
                        <Field name="reason" label="Reason" />
                        <button disabled={write.isPending}>
                          Record change
                        </button>
                      </form>
                    </details>
                  )}
              </article>
            ))}
          </section>
          <section>
            <h2>Daily report</h2>
            <Info error={report.error} pending={report.isPending} />
            <Table head={['Status', 'Total']}>
              {Object.entries(report.data?.counts ?? {}).map(([k, v]) => (
                <tr key={k}>
                  <td>
                    <StatusPill status={k} />
                  </td>
                  <td>{v}</td>
                </tr>
              ))}
            </Table>
          </section>
        </>
      )}
      <Info error={write.error} />
      <Verify />
    </>
  );
}
