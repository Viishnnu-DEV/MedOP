import { useRead } from '../../api/client';
import { Info } from '../../components/common';
type Row = {
  day: string;
  hour: number;
  load: number;
  wait: number | null;
  predicted: number | null;
  error: number | null;
  rating: number | null;
  responses: number;
  missed: number;
};
export function Insights() {
  const q = useRead<Row[]>('/admin/insights'),
    rows = q.data ?? [],
    days = [...new Set(rows.map((r) => r.day))];
  const sum = (key: 'load' | 'missed' | 'responses', day?: string) =>
    rows.reduce((total, r) => total + (!day || r.day === day ? r[key] : 0), 0);
  const busiest = [...days].sort((a, b) => sum('load', b) - sum('load', a))[0];
  const rating = rows.reduce((n, r) => n + (r.rating ?? 0) * r.responses, 0);
  return (
    <section id="insights">
      <h2>Queue patterns · 30 days</h2>
      <Info error={q.error} pending={q.isPending} />
      {busiest ? (
        <>
          <p>
            Busiest day: {busiest} · {sum('load', busiest)} visits
          </p>
          <p>
            Feedback:{' '}
            {sum('responses')
              ? `${(rating / sum('responses')).toFixed(1)} / 5`
              : 'No ratings'}{' '}
            · {sum('responses')} responses
          </p>
          <h3>Hourly load · UTC</h3>
          {days.map((day) => (
            <div key={day}>
              {day}
              <div className="heat">
                {Array.from({ length: 24 }, (_, hour) => {
                  const count =
                    rows.find((r) => r.day === day && r.hour === hour)?.load ??
                    0;
                  return (
                    <span
                      key={hour}
                      title={`${hour}:00 · ${count} visits`}
                      style={{
                        background: `rgb(45 210 180 / ${(count / Math.max(...rows.map((r) => r.load))) * 0.4 + 0.04})`,
                      }}
                    >
                      {count || '·'}
                    </span>
                  );
                })}
              </div>
            </div>
          ))}
          <h3>Estimated vs actual wait · minutes</h3>
          <div className="wait-grid">
            {rows.map((r) => (
              <article key={`${r.day}-${r.hour}`}>
                <strong>
                  {r.day} · {r.hour}:00
                </strong>{' '}
                {(['predicted', 'wait', 'error'] as const).map((k) => (
                  <p key={k}>
                    {
                      {
                        predicted: 'Estimate',
                        wait: 'Actual',
                        error: 'Absolute error',
                      }[k]
                    }{' '}
                    {r[k]?.toFixed(1) ?? '—'}{' '}
                    {r[k] !== null && (
                      <meter
                        aria-label={k}
                        min={0}
                        max={Math.max(
                          1,
                          ...rows.map((x) =>
                            Math.max(
                              x.predicted ?? 0,
                              x.wait ?? 0,
                              x.error ?? 0,
                            ),
                          ),
                        )}
                        value={r[k]}
                      />
                    )}
                  </p>
                ))}
              </article>
            ))}
          </div>
          <h3>No-show trend</h3>
          {days.map((day) => (
            <p key={day}>
              {day}{' '}
              <meter
                aria-label="No-show rate"
                value={sum('missed', day) / sum('load', day)}
              />{' '}
              {Math.round((sum('missed', day) * 100) / sum('load', day))}%
            </p>
          ))}
        </>
      ) : (
        !q.isPending && <p>No visits yet.</p>
      )}
    </section>
  );
}
