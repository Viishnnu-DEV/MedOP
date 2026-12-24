import { useEffect, useState } from 'react';
import { Link, Navigate, useParams } from 'react-router-dom';
import { useRead } from '../../api/client';
import { Info } from '../../components/common';
import { tr } from '../../i18n';
export function Display() {
  const { id } = useParams(),
    [speech, setSpeech] = useState(false);
  const { data, error, refetch, isPending } = useRead<{
    serving: string | null;
    next: string[];
    bulletin: string | null;
    paused: boolean;
  }>(`/display/${id}`, true, true);
  useEffect(() => {
    const s = new EventSource(`/api/display/${id}/stream`);
    s.onmessage = () => void refetch();
    return () => s.close();
  }, [id, refetch]);
  useEffect(() => {
    if (speech && data?.serving) {
      const voice = new SpeechSynthesisUtterance(data.serving);
      speechSynthesis.speak(voice);
      return () => speechSynthesis.cancel();
    }
  }, [speech, data?.serving]);
  return (
    <main className="television">
      <span className="demo-label">Demo data</span>
      <Info error={error} pending={isPending} />
      <h1>{tr('Now serving')}</h1>
      <div aria-live="polite">
        <strong key={data?.serving}>{data?.serving ?? '—'}</strong>
        <p>
          {data?.paused ? 'Calls paused · ' : ''}
          {data?.bulletin}
        </p>
        <h2>{tr('Up next')}</h2>
        <p>{data?.next.join('   ·   ') || '—'}</p>
      </div>
      <button
        disabled={!('speechSynthesis' in window)}
        aria-pressed={speech}
        onClick={() => setSpeech(!speech)}
      >
        Speech {speech ? 'on' : 'off'}
      </button>
      <button
        onClick={() => void document.documentElement.requestFullscreen?.()}
      >
        Full screen
      </button>
    </main>
  );
}
export function CheckIn({ patient }: { patient: boolean }) {
  const { id } = useParams(),
    q = useRead<{ id: string; hospitalId: string; name: string }>(
      `/check-in/${id}`,
    );
  useEffect(() => {
    if (q.data) sessionStorage.setItem('checkIn', JSON.stringify(q.data));
  }, [q.data]);
  if (patient && q.data) return <Navigate to="/desk" state={q.data} replace />;
  return (
    <section>
      <h1>Check in</h1>
      <Info pending={q.isPending} error={q.error} />
      {q.data && (
        <>
          <p>{q.data.name}</p>
          <Link className="button" to="/login">
            Sign in
          </Link>
          <Link to="/register">Create account</Link>
        </>
      )}
    </section>
  );
}
export function Receipt() {
  const { id } = useParams(),
    [copyStatus, setCopyStatus] = useState('');
  const q = useRead<{
    tokenRef: string;
    events: {
      eventType: string;
      createdAt: string;
      eventHash: string;
      proofValid: boolean;
      verdict: string;
    }[];
  }>(`/receipts/${id}`);
  return (
    <section>
      <h1>{tr('Visit receipt')}</h1>
      <Info pending={q.isPending} error={q.error} />
      {q.data && (
        <>
          <code>{q.data.tokenRef}</code>
          <p>Anyone with this link can view these audit facts.</p>
          <button
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(location.href);
                setCopyStatus('Link copied');
              } catch {
                setCopyStatus('Copy the address from your browser.');
              }
            }}
          >
            Copy public link
          </button>
          <button
            className="secondary"
            disabled={q.isFetching}
            onClick={() => void q.refetch()}
          >
            Refresh proofs
          </button>
          <p role="status">
            {copyStatus}{' '}
            {q.isFetching
              ? 'Checking proofs…'
              : `${q.data.events.filter((e) => e.verdict === 'VERIFIED').length} of ${q.data.events.length} events verified`}
          </p>
          <ol className="receipt-trail" aria-label="Queue event timeline">
            {q.data.events.map((e) => (
              <li key={e.eventHash} className={e.verdict}>
                <h2>{e.eventType}</h2>
                <time dateTime={e.createdAt}>
                  {new Date(e.createdAt).toLocaleString()} (local)
                </time>
                <details>
                  <summary>Event hash</summary>
                  <code>{e.eventHash}</code>
                </details>
                <p>Proof: {e.proofValid ? 'valid' : 'not verified'}</p>
                <strong>
                  {e.verdict === 'MISMATCH'
                    ? 'Flagged for investigation'
                    : e.verdict}
                </strong>
              </li>
            ))}
          </ol>
        </>
      )}
    </section>
  );
}
