import { StatusPill } from '../../components/ui';
import { useState, lazy, Suspense } from 'react';
const Insights = lazy(async () => ({
  default: (await import('../admin/Insights.js')).Insights,
}));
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
  steps?: { sibling: string; parent: string }[];
  onChainRoot?: string;
  batchId?: string;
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
function Verification({ r, explorer }: { r: Result; explorer?: string }) {
  return (
    <article className="proof-card">
      <h3 className={'verdict ' + r.verdict}>
        <span aria-hidden="true">
          {r.verdict === 'VERIFIED'
            ? '✓'
            : r.verdict === 'MISMATCH'
              ? '!'
              : '◷'}{' '}
        </span>
        {r.verdict === 'MISMATCH' ? 'Flagged for investigation' : r.verdict}
      </h3>
      <p>
        Batch <code>{r.batchId ?? 'Pending'}</code>
      </p>
      <ol className="path">
        <li>
          Event hash <code>{r.eventHash}</code>
        </li>
        {r.steps?.map((step, i) => (
          <li key={i} style={{ animationDelay: `${i * 0.18}s` }}>
            Sibling {i + 1} <code>{step.sibling}</code>Sorted-pair hash{' '}
            <code>{step.parent}</code>
          </li>
        ))}
      </ol>
      <div className="roots">
        <div>
          Computed root<code>{r.steps?.at(-1)?.parent ?? r.eventHash}</code>
        </div>
        <div>
          On-chain root<code>{r.onChainRoot ?? 'Not available'}</code>
        </div>
      </div>
      {explorer && r.txHash && (
        <a
          href={new URL(`/tx/${r.txHash}`, explorer).href}
          target="_blank"
          rel="noreferrer"
        >
          View transaction
        </a>
      )}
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
  const health = useRead<{
      network: string;
      chainId: number;
      address: string;
      last: string;
      pending: number;
      explorer?: string;
    }>('/chain/health', true, true),
    chain = health.data;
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
      <Info error={health.error} pending={health.isPending} />
      {chain && (
        <section>
          <h3>
            {chain.network} · Chain {chain.chainId}
          </h3>
          <code>{chain.address}</code>
          <p>
            Last confirmation: {chain.last ?? 'None'} · {chain.pending} pending
          </p>
          {chain.chainId === 31337 && (
            <strong>
              Local Hardhat resets on restart. Previous commitments may be
              unavailable.
            </strong>
          )}
        </section>
      )}
      {admin && (
        <Suspense fallback={<Info pending />}>
          <Insights />
        </Suspense>
      )}
      <p>
        Verify queue history against a blockchain commitment without disclosing
        patient details.
      </p>
      <section id="audit">
        <p className="section-kicker">Event ledger</p>
        <h2>Audit events</h2>
        <Info pending={events.isPending} error={events.error} />
        {events.data?.length === 0 && <p>No events on this page.</p>}
        <ol className="audit-feed">
          {events.data?.map((e) => (
            <li key={e.id} data-lit={e.anchoringStatus === 'ANCHORED'}>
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
      <section id="anchors">
        <p className="section-kicker">Chain commitments</p>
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
            <StatusPill status={a.status} />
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
      <section className="verification" aria-live="polite">
        <h2>Verification result</h2>
        {verify.data && (
          <button onClick={() => window.print()}>
            Print verification report
          </button>
        )}
        <Info pending={verify.isPending} error={verify.error} />
        {verify.data?.map((r) => (
          <Verification key={r.eventId} r={r} explorer={chain?.explorer} />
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
