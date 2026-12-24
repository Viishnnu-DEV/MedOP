import { useState } from 'react';
import { useRead, type Dept, type Token } from '../../api/client';
import { DeskTitle } from '../../components/Visual';
import { Button, Card, EmptyState, StatusPill } from '../../components/ui';
import { Info } from '../../components/common';
import { useOnline } from '../../components/useOnline';
import { tr } from '../../i18n';

export function Nurse() {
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
                  onChange={(e) => select(e.target.value)}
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
                <p>
                  Read only · Updated{' '}
                  {new Date(q.dataUpdatedAt).toLocaleTimeString()}
                </p>
                <div aria-live="polite">
                  {q.data?.length ? (
                    <ul>
                      {q.data.map((t) => (
                        <li key={t.tokenNumber}>
                          <strong>{t.tokenNumber}</strong>
                          <StatusPill status={t.status} />
                          <span>
                            {t.arrived ? '✓ Arrived' : 'Arrival not recorded'}
                          </span>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <EmptyState kind="queue">
                      No active tokens in this department.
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
