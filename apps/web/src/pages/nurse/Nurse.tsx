import { useState } from 'react';
import { useRead, useLive, type Dept, type Token } from '../../api/client';
import { DeskTitle, Metric, Segments } from '../../components/Visual';
import { Button, Card, EmptyState, StatusPill } from '../../components/ui';
import { Info } from '../../components/common';
import { useOnline } from '../../components/useOnline';
import { tr } from '../../i18n';
import { Visit } from '../Visit';

const views = ['All active', 'Waiting', 'Arrived', 'In progress'] as const;
export function Nurse() {
  const [view, setView] = useState<(typeof views)[number]>('All active');
  const [search, find] = useState('');
  const [department, select] = useState('');
  const online = useOnline();
  const assignments = useRead<Dept[]>('/me/departments', true, true);
  const selected =
    assignments.data?.find((d) => d.id === department) ?? assignments.data?.[0];
  const q = useRead<Pick<Token, 'tokenNumber' | 'arrived' | 'status'>[]>(
    `/nurse/queue/${selected?.id}`,
    !!selected,
    true,
  );
  const error = assignments.error ?? q.error;
  useLive(undefined, selected?.id);
  const visible = q.data?.filter(
    (t) =>
      t.tokenNumber.includes(search.trim().toUpperCase()) &&
      (view === 'All active' ||
        (view === 'Arrived'
          ? t.arrived
          : view === 'Waiting'
            ? t.status === 'WAITING'
            : t.status !== 'WAITING')),
  );
  return (
    <>
      <DeskTitle
        label="Nurse desk"
        title="Today’s queue"
        detail="View active tokens in your assigned departments."
        icon="queue"
      />
      <Card id="operations" className="nurse-queue">
        <h2>{tr('Department queue')}</h2>
        {!online ? (
          <EmptyState kind="offline">
            Reconnect for current queue information.
          </EmptyState>
        ) : assignments.isPending ? (
          <Info pending />
        ) : (
          <>
            {selected && (
              <label>
                {tr('Department')}
                <select
                  value={selected.id}
                  onChange={(e) => {
                    select(e.target.value);
                    find('');
                    setView('All active');
                  }}
                >
                  {assignments.data?.map((d) => (
                    <option value={d.id} key={d.id}>
                      {d.name}
                    </option>
                  ))}
                </select>
              </label>
            )}
            {error ? (
              <>
                <Info error={error} />
                <Button
                  onClick={() => {
                    void assignments.refetch();
                    if (selected) void q.refetch();
                  }}
                >
                  Retry
                </Button>
              </>
            ) : !selected ? (
              <EmptyState kind="queue">
                No assigned departments. Contact your administrator.
              </EmptyState>
            ) : q.isPending ? (
              <Info pending />
            ) : (
              <>
                {selected.paused && <p role="status">Calls paused</p>}
                {selected.bulletin && <p role="status">{selected.bulletin}</p>}
                <div className="metric-grid">
                  <Metric
                    label="Waiting"
                    value={
                      q.data?.filter((t) => t.status === 'WAITING').length ?? 0
                    }
                  />
                  <Metric
                    label="Arrived"
                    value={q.data?.filter((t) => t.arrived).length ?? 0}
                  />
                  <Metric
                    label="In progress"
                    value={
                      q.data?.filter((t) => t.status !== 'WAITING').length ?? 0
                    }
                  />
                </div>
                <label>
                  Find token
                  <input
                    type="search"
                    value={search}
                    onChange={(e) => find(e.target.value)}
                  />
                </label>
                <Segments
                  label="Show active tokens"
                  items={views}
                  value={view}
                  onChange={setView}
                />
                <p>
                  Queue updated {new Date(q.dataUpdatedAt).toLocaleTimeString()}
                </p>
                <div aria-live="polite">
                  {visible?.length ? (
                    <ul>
                      {visible.map((t) => (
                        <li key={t.tokenNumber}>
                          <strong>{t.tokenNumber}</strong>
                          <StatusPill status={t.status} />
                          <span>
                            {t.arrived ? '✓ Arrived' : 'Arrival not recorded'}
                          </span>
                          <Visit
                            department={selected.id}
                            number={t.tokenNumber}
                          />
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <EmptyState kind="queue">
                      {q.data?.length
                        ? 'No matching tokens.'
                        : 'No active tokens in this department.'}
                    </EmptyState>
                  )}
                </div>
              </>
            )}
          </>
        )}
      </Card>
    </>
  );
}
