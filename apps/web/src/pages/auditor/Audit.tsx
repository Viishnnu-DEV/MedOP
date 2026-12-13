import { useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { api, useRead, useWrite } from '../../api/client';
import { Info } from '../../components/common';
type EventRow = {
  id: string;
  eventType: string;
  newStatus: string;
  oldStatus?: string;
  createdAt: string;
  anchoringStatus: string;
};
type Result = {
  eventId: string;
  verdict: string;
  hashMatches: boolean;
  proofValid: boolean;
  onChainRootMatches: boolean;
  eventHash: string;
  root?: string;
  proof?: string[];
  txHash?: string;
  network?: string;
};
type Anchor = {
  batchId: string;
  status: string;
  attempts: number;
  eventCount: number;
  network: string;
  transactionHash?: string;
};
function Verification({ r }: { r: Result }) {
  return (
    <article className="proof-card">
      <h3 className={'verdict ' + r.verdict}>
        {r.verdict === 'MISMATCH' ? 'Flagged for investigation' : r.verdict}
      </h3>
      <dl>
        {Object.entries({
          'Event ID': r.eventId,
          'Recomputed hash': r.eventHash,
          'Hash matches': String(r.hashMatches),
          'Proof valid': String(r.proofValid),
          'On-chain root matches': String(r.onChainRootMatches),
          'Batch root': r.root,
          Transaction: r.txHash,
          Network: r.network,
        }).map(([k, v]) => (
          <div key={k}>
            <dt>
              <strong>{k}</strong>
            </dt>
            <dd>
              <code>{v ?? 'Not available'}</code>
            </dd>
          </div>
        ))}
      </dl>
      <details>
        <summary>Merkle siblings</summary>
        {r.proof?.length ? (
          r.proof.map((v, i) => (
            <p key={i}>
              <code>{v}</code>
            </p>
          ))
        ) : (
          <p>No siblings.</p>
        )}
      </details>
    </article>
  );
}
export function Audit({ admin }: { admin: boolean }) {
  const [page, setPage] = useState(1),
    events = useRead<EventRow[]>(`/audit/events?page=${page}`, true, true),
    anchors = useRead<Anchor[]>('/anchors', true, true),
    write = useWrite();
  const verify = useMutation({
    mutationFn: async ({ id, batch }: { id: string; batch?: boolean }) =>
      batch
        ? api<Result[]>(`/audit/verify-batch/${id}`, 'POST')
        : [await api<Result>(`/audit/${id}/verify`)],
  });
  const reports = useRead<
    {
      day: string;
      tokens: number;
      noShowPercent: number;
      avgConsultMinutes: number | null;
    }[]
  >('/admin/analytics', admin);
  return (
    <>
      <h2>Audit workspace</h2>
      <p>
        Verify queue history against a blockchain commitment without disclosing
        patient details.
      </p>
      <section id="audit"><p className="section-kicker">Event ledger</p>
        <h2>Audit events</h2>
        <Info pending={events.isPending} error={events.error} />
        {events.data?.length === 0 && <p>No events on this page.</p>}
        <ol className="audit-feed">
          {events.data?.map((e) => (
            <li key={e.id}>
              <strong>{e.eventType}</strong> ·{' '}
              {new Date(e.createdAt).toLocaleString()}
              <p>
                {e.oldStatus ?? 'New'} → {e.newStatus} · {e.anchoringStatus}
              </p>
              <button
                disabled={verify.isPending}
                onClick={() => verify.mutate({ id: e.id })}
              >
                Verify event
              </button>
            </li>
          ))}
        </ol>
        <button disabled={page === 1} onClick={() => setPage(page - 1)}>
          Previous
        </button>
        <button
          disabled={(events.data?.length ?? 0) < 25}
          onClick={() => setPage(page + 1)}
        >
          Next page
        </button>
      </section>
      <section id="anchors"><p className="section-kicker">Chain commitments</p>
        <h2>Blockchain anchors</h2>
        {admin && (
          <button
            disabled={write.isPending}
            onClick={() => write.mutate({ path: '/anchors/run' })}
          >
            Run anchoring now
          </button>
        )}
        <Info error={write.error} />
        <Info error={anchors.error} pending={anchors.isPending} />
        {anchors.data?.length === 0 && <p>No batches yet.</p>}
        {anchors.data?.map((a) => (
          <article key={a.batchId}>
            <strong>{a.status}</strong>
            <p>
              <code>{a.batchId}</code>
            </p>
            <p>
              {a.eventCount} events · {a.network} · {a.attempts} attempts
            </p>
            <button
              disabled={verify.isPending}
              onClick={() => verify.mutate({ id: a.batchId, batch: true })}
            >
              Verify batch
            </button>
          </article>
        ))}
      </section>
      <section aria-live="polite">
        <h2>Verification result</h2>
        <Info pending={verify.isPending} error={verify.error} />
        {verify.data?.map((r) => (
          <Verification key={r.eventId} r={r} />
        ))}
        {verify.isIdle && <p>Select an event or batch to verify.</p>}
      </section>
      {admin && (
        <section>
          <h2>Daily analytics</h2>
          <Info pending={reports.isPending} error={reports.error} />
          {reports.data?.length === 0 && <p>No visits recorded.</p>}
          {reports.data?.map((r) => (
            <p key={r.day}>
              <strong>{r.day}</strong> · {r.tokens} tokens ·{' '}
              {r.noShowPercent.toFixed(1)}% no-show ·{' '}
              {r.avgConsultMinutes === null
                ? 'No completed consultations'
                : `${r.avgConsultMinutes.toFixed(1)} min average consultation`}
            </p>
          ))}
        </section>
      )}
    </>
  );
}
