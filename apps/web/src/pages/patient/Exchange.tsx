import { Link, useParams } from 'react-router-dom';
import { useQuery, useMutation } from '@tanstack/react-query';
import {
  ayushLabels,
  ayushSystems,
  type VisitExchange,
} from '@medichain/shared';
import { api } from '../../api/client';
import { StatusPill, EmptyState } from '../../components/ui';
import { useOnline } from '../../components/useOnline';
import './exchange.css';

async function download(path: string) {
  const data = await api<{ resourceType: string }>(path + '/fhir');
  if (data.resourceType !== 'Bundle') throw Error('No bundle available.');
  const url = URL.createObjectURL(
    new Blob([JSON.stringify(data, null, 2)], {
      type: 'application/fhir+json',
    }),
  );
  const link = document.createElement('a');
  link.href = url;
  link.download = 'demo-visit.fhir.json';
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
export function Exchange() {
  const { id } = useParams();
  const path = `/exchange/${id}`,
    online = useOnline();
  const query = useQuery({
    queryKey: [path],
    queryFn: () => api<VisitExchange>(path),
    retry: false,
    gcTime: 0,
    refetchInterval: 5000,
  });
  const view = query.data;
  const save = useMutation({
    networkMode: 'always',
    gcTime: 0,
    mutationFn: (action: object) =>
      api(path, 'POST', { ...action, revision: view?.revision }),
    onSettled: async () => {
      await query.refetch();
    },
  });
  const file = useMutation({
    networkMode: 'always',
    gcTime: 0,
    mutationFn: () => download(path),
  });
  if (!online)
    return (
      <EmptyState kind="offline">
        Reconnect to access private visit data.
      </EmptyState>
    );
  return (
    <div className="consent-page exchange">
      <Link className="back-link" to={`/tokens/${id}`}>
        ← Back to token
      </Link>
      <p className="section-kicker">Demo data · Private visit</p>
      <h1>Visit summary</h1>
      {query.error ? (
        <section>
          <p role="alert">
            Visit unavailable. Check your token and Visit questionnaire
            permission for this hospital and profile.
          </p>
          <Link to="/permissions">Manage permissions</Link>{' '}
          <button onClick={() => void query.refetch()}>Retry</button>
        </section>
      ) : !view ? (
        <p role="status">Opening visit…</p>
      ) : (
        <>
          <div className="exchange-head">
            <strong>{view.tokenNumber}</strong>
            <StatusPill status={view.status} />
          </div>
          {save.error && (
            <p role="alert">
              Could not save. Check permissions and the current visit, then try
              again.
            </p>
          )}
          <div className="permission-layout">
            <div>
              {view.canEnter ? (
                <section>
                  <p className="section-kicker">Optional · Patient Reported</p>
                  <h2>AYUSH intake</h2>
                  <p>
                    Record fictional practices or products for the doctor. Enter
                    “None” where needed. This does not change your queue
                    position.
                  </p>
                  <form
                    autoComplete="off"
                    onSubmit={(e) => {
                      e.preventDefault();
                      save.mutate({
                        kind: 'ayush',
                        ...Object.fromEntries(new FormData(e.currentTarget)),
                      });
                    }}
                  >
                    <label>
                      {ayushLabels.system}
                      <select required defaultValue="" name="system">
                        <option value="" disabled>
                          Select a system
                        </option>
                        {ayushSystems.map((system) => (
                          <option key={system}>{system}</option>
                        ))}
                      </select>
                    </label>
                    {(['practices', 'products', 'duration'] as const).map(
                      (key) => (
                        <label key={key}>
                          {ayushLabels[key]}
                          <input
                            name={key}
                            required
                            pattern=".*\S.*"
                            maxLength={key === 'duration' ? 80 : 240}
                          />
                        </label>
                      ),
                    )}
                    <p>
                      Review before saving. Only the doctor can correct a saved
                      response.
                    </p>
                    <button disabled={save.isPending}>
                      Save AYUSH details
                    </button>
                  </form>
                </section>
              ) : (
                !view.items.some((i) => i.key === 'ayush-system') &&
                ['WAITING', 'CALLED'].includes(view.status) && (
                  <section>
                    <h2>AYUSH intake</h2>
                    <p>
                      Allow care-team access to enter details before
                      consultation.
                    </p>
                    <Link to="/permissions">Manage permissions</Link>
                  </section>
                )
              )}
              <section>
                <h2>Recorded details</h2>
                {!view.items.length && !view.assessment && (
                  <p>No measurements or responses recorded yet.</p>
                )}
                <dl>
                  {view.items.map((item) => (
                    <div key={item.key}>
                      <dt>{item.label}</dt>
                      <dd>
                        {item.value} {item.unit}
                      </dd>
                      <dd>
                        <small>
                          {item.source === 'Doctor Verified'
                            ? '✓ Doctor Verified'
                            : `${item.source} · Unverified`}
                        </small>
                      </dd>
                      {item.value !== item.original && (
                        <dd>
                          Original ·{' '}
                          {item.unit ? 'Hospital Record' : 'Patient Reported'}:{' '}
                          {item.original} {item.unit}
                        </dd>
                      )}
                    </div>
                  ))}
                </dl>
                {view.assessment && (
                  <>
                    <h3>Doctor Verified · Assessment</h3>
                    <p>{view.assessment}</p>
                    <h3>Follow-up</h3>
                    <p>{view.followUp}</p>
                  </>
                )}
              </section>
            </div>
            <div>
              <section>
                <p className="section-kicker">Local simulation</p>
                <h2>ABHA sandbox</h2>
                <p>
                  Use a fictional identifier for this visit’s export. No
                  national registry is contacted.
                </p>
                <p role="status">
                  <strong>{view.abha ?? 'Not linked'}</strong>
                </p>
                <button
                  className="secondary"
                  disabled={save.isPending}
                  onClick={() =>
                    save.mutate({ kind: 'sandbox', linked: !view.abha })
                  }
                >
                  {view.abha ? 'Unlink demo ID' : 'Link demo ID'}
                </button>
              </section>
              <section>
                <h2>FHIR R4 export</h2>
                <p>
                  Download the latest saved data as a JSON bundle. Includes
                  original answers, recorded measurements, doctor reviews and
                  saved notes. Scans and queue history are excluded.
                </p>
                <p>The file is unencrypted. Use demo data only.</p>
                <button
                  disabled={file.isPending || save.isPending}
                  onClick={() => file.mutate()}
                >
                  Download FHIR R4
                </button>
                {file.error && (
                  <p role="alert">
                    Export unavailable. Check access and try again.
                  </p>
                )}
                {file.isSuccess && (
                  <p role="status">
                    Download requested. Download again after changes.
                  </p>
                )}
              </section>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
