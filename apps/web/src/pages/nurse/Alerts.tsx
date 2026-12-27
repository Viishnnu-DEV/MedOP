import { useQuery, useMutation } from '@tanstack/react-query';
import { api } from '../../api/client';
import { useOnline } from '../../components/useOnline';
import type { StaffAlert } from '@medichain/shared';

export function Alerts() {
  const online = useOnline();
  const path = '/intake/alerts';
  const feed = useQuery({
    queryKey: [path],
    queryFn: () => api<StaffAlert[]>(path),
    retry: false,
    gcTime: 0,
    refetchInterval: 4000,
    refetchIntervalInBackground: true,
  });
  const ack = useMutation({
    mutationFn: (id: string) => api(`${path}/${id}/acknowledge`, 'POST'),
    networkMode: 'always',
    onSettled: () => feed.refetch(),
  });
  if (!online || feed.error)
    return (
      <p role="alert">
        Staff alerts unavailable. Check directly with staff.{' '}
        <button onClick={() => void feed.refetch()}>Retry</button>
      </p>
    );
  if (!feed.data) return <p role="status">Checking staff alerts…</p>;
  return (
    <section aria-label="Staff alerts" className="staff-alerts">
      {!feed.data.length ? (
        <p>No active screening alerts</p>
      ) : (
        <>
          <h2>Screening alerts</h2>
          <p>
            Demo rules, not clinically approved · Patient Reported · 90-second
            target
          </p>
          {feed.data.map((a) => (
            <article key={a.id} className={a.acknowledgedAt ? '' : 'urgent'}>
              <div
                key={a.reminders}
                role={a.acknowledgedAt ? 'status' : 'alert'}
              >
                <strong>
                  {a.acknowledgedAt
                    ? '✓ Acknowledged'
                    : a.reminders
                      ? `⚠ Overdue · Reminder ${a.reminders}`
                      : '⚠ Attention needed'}{' '}
                  · {a.department} · {a.tokenNumber}
                </strong>
                <p>
                  {a.question} Yes · Rule v{a.version} ·{' '}
                  {new Date(a.raisedAt).toLocaleTimeString()}
                </p>
              </div>
              {a.acknowledgedAt ? (
                <span>
                  Response: {a.seconds}s ·{' '}
                  {Date.parse(a.acknowledgedAt) - Date.parse(a.raisedAt) <=
                  90000
                    ? 'Within target'
                    : 'After target'}
                </span>
              ) : (
                <>
                  <span>{a.seconds}s elapsed </span>
                  <button
                    disabled={ack.isPending}
                    onClick={() => ack.mutate(a.id)}
                  >
                    Acknowledge
                  </button>
                </>
              )}
            </article>
          ))}
        </>
      )}
      {ack.error && (
        <p role="alert">
          Could not confirm acknowledgement. Check the updated list.
        </p>
      )}
    </section>
  );
}
