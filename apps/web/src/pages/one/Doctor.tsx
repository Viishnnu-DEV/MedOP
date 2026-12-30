import { useState, useEffect, useRef } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { label, type Chart } from '@medichain/shared';
import {
  api,
  useRead,
  useLive,
  type Dept,
  type User,
  type Token,
} from '../../api/client';
import './one.css';
type Row = Token & { chart: Chart | null; revision: number; moved: boolean };
const base = '/one/doctor';
const flags = (chart: Chart) =>
  chart.alerts
    .map((a) =>
      a.field === 'sentence' ? 'Cannot speak a full sentence' : label(a.value),
    )
    .join(' · ');
function bell(ctx: AudioContext) {
  const beep = ctx.createOscillator(),
    gain = ctx.createGain();
  beep.frequency.value = 740;
  gain.gain.value = 0.16;
  beep.connect(gain).connect(ctx.destination);
  gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.7);
  beep.start();
  beep.stop(ctx.currentTime + 0.7);
}
export function Doctor() {
  const me = useRead<{ user: User }>('/auth/me'),
    qc = useQueryClient();
  const [error, fail] = useState(false),
    [audio, setAudio] = useState<AudioContext>();
  function unlock() {
    if (!window.AudioContext) return;
    const ctx = audio ?? new AudioContext();
    void ctx.resume();
    setAudio(ctx);
  }
  const user = me.data?.user;
  const depts = useRead<Dept[]>('/me/departments', user?.role === 'DOCTOR');
  const [choice, pick] = useState('');
  const dept = depts.data?.find((d) => d.id === choice) ?? depts.data?.[0];
  async function logout() {
    await api('/auth/logout', 'POST');
    qc.clear();
    location.reload();
  }
  return (
    <div className="doctor">
      <header>
        <strong>
          <i>✚</i> MediChain OP
        </strong>
        <span>Demo · Doctor desk</span>
        {user && <button onClick={() => void logout()}>Sign out</button>}
      </header>
      {!user ? (
        <form
          className="panel login"
          onSubmit={async (e) => {
            e.preventDefault();
            const data = Object.fromEntries(new FormData(e.currentTarget));
            unlock();
            fail(false);
            try {
              await api('/auth/login', 'POST', data);
              await me.refetch();
            } catch {
              fail(true);
            }
          }}
        >
          <p className="overline">DemoCare Hospital</p>
          <h1>Doctor sign in</h1>
          <label>
            Email
            <input name="identifier" type="email" required />
          </label>
          <label>
            Password
            <input name="password" type="password" required />
          </label>
          {error && <p role="alert">Sign in failed. Check your details.</p>}
          <button className="primary wide">Sign in</button>
        </form>
      ) : user.role !== 'DOCTOR' ? (
        <p>Only assigned doctors can use this desk.</p>
      ) : (
        <>
          <div className="toolbar">
            <select
              aria-label="Department"
              value={dept?.id}
              onChange={(e) => pick(e.target.value)}
            >
              {depts.data?.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name}
                </option>
              ))}
            </select>
            <button
              onClick={() => {
                if (audio) {
                  void audio.close();
                  setAudio(undefined);
                } else unlock();
              }}
            >
              {audio ? '♫ Sound on' : 'Enable sound'}
            </button>
          </div>
          {dept ? (
            <Desk key={dept.id} dept={dept} audio={audio} />
          ) : (
            <p>{depts.isLoading ? 'Loading…' : 'No available department'}</p>
          )}
        </>
      )}
    </div>
  );
}
function Desk({ dept, audio }: { dept: Dept; audio?: AudioContext }) {
  const path = base + '/queue/' + dept.id;
  const query = useQuery({
    queryKey: [path],
    queryFn: () => api<Row[]>(path),
    refetchInterval: 3000,
    retry: false,
  });
  useLive(undefined, dept.id);
  const [id, pick] = useState(''),
    [busy, lock] = useState(false),
    [error, fail] = useState(false);
  const rows = query.data ?? [];
  const active = rows.filter((r) => r.status !== 'COMPLETED');
  const row =
    rows.find((r) => r.id === id) ??
    active.find((r) => r.status === 'IN_CONSULTATION') ??
    active.find((r) => r.status === 'CALLED') ??
    active[0] ??
    rows[0];
  const alerts = rows.filter((r) => r.chart?.alerts.some((a) => !a.ack));
  const tones = alerts
    .map((a) => a.id + ':' + a.chart!.alerts.length)
    .join(',');
  useEffect(() => {
    if (!tones || !audio) return;
    bell(audio);
    const timer = setInterval(() => bell(audio), 90000);
    return () => clearInterval(timer);
  }, [tones, audio]);
  async function act(route: string, data?: object, method = 'POST') {
    if (busy) return;
    lock(true);
    fail(false);
    try {
      const result = await api<{ id?: string } | undefined>(
        route,
        method,
        data,
      );
      if (result?.id) pick(result.id);
      await query.refetch();
    } catch {
      fail(true);
    } finally {
      lock(false);
    }
  }
  if (query.isError)
    return (
      <p role="alert">
        Queue unavailable. Reconnecting…{' '}
        <button onClick={() => location.reload()}>Sign in again</button>
      </p>
    );
  return (
    <main>
      {alerts.map((r) => (
        <div key={r.id} className="danger" role="alert">
          <strong>
            ⚠ {r.tokenNumber} · {flags(r.chart!)}
          </strong>
          <small>Demo rules, not clinically approved</small>
          <button onClick={() => pick(r.id)}>Review</button>{' '}
          <button
            disabled={busy}
            onClick={() => {
              pick(r.id);
              void act(base + '/visit/' + r.id, { kind: 'ack' });
            }}
          >
            Acknowledge
          </button>
        </div>
      ))}
      {error && (
        <p role="alert">
          Could not save. Refresh the visit and check its status.
        </p>
      )}
      <div className="workspace">
        <aside className="panel">
          <p className="overline">Today’s queue</p>
          <h2>{active.filter((r) => r.status === 'WAITING').length} waiting</h2>
          <button
            className="primary wide"
            disabled={busy || !active.some((t) => t.status === 'WAITING')}
            onClick={() =>
              void act('/departments/' + dept.id + '/call-next', {})
            }
          >
            Call next →
          </button>
          {[...active, ...rows.filter((r) => r.status === 'COMPLETED')].map(
            (r) => (
              <button
                key={r.id}
                aria-pressed={row?.id === r.id}
                className="queue"
                onClick={() => pick(r.id)}
              >
                {r.chart?.alerts.length ? '⚠ ' : ''}
                {r.tokenNumber}
                <small>{r.status.replaceAll('_', ' ').toLowerCase()}</small>
              </button>
            ),
          )}
        </aside>
        <article className="panel">
          {!row ? (
            <h2>{query.isLoading ? 'Loading…' : 'No visits yet'}</h2>
          ) : (
            <>
              <div className="row">
                <h2>{row.tokenNumber}</h2>
                <b>{row.status.replaceAll('_', ' ')}</b>
              </div>
              {row.chart ? (
                <Review
                  key={row.id + ':' + row.chart.version}
                  row={row}
                  chart={row.chart}
                  busy={busy}
                  act={(data) => void act(base + '/visit/' + row.id, data)}
                />
              ) : (
                <p>Queue only · No shared answers</p>
              )}
              {row.status === 'CALLED' && (
                <button
                  className="primary wide"
                  disabled={busy}
                  onClick={() =>
                    void act(
                      '/tokens/' + row.id + '/status',
                      { action: 'IN_CONSULTATION' },
                      'PATCH',
                    )
                  }
                >
                  Start consultation
                </button>
              )}
              {row.status === 'IN_CONSULTATION' && (
                <button
                  className="wide"
                  disabled={busy || (!!row.chart && !row.chart.version)}
                  onClick={() =>
                    void act(
                      '/tokens/' + row.id + '/status',
                      { action: 'COMPLETED' },
                      'PATCH',
                    )
                  }
                >
                  Complete
                </button>
              )}
            </>
          )}
        </article>
      </div>
    </main>
  );
}
function Review({
  row,
  chart: c,
  busy,
  act,
}: {
  row: Row;
  chart: Chart;
  busy: boolean;
  act: (data: object) => void;
}) {
  const history = useRead<Chart[]>(base + '/history/' + row.id);
  const [edits, edit] = useState<Record<string, string>>({}),
    [notes, write] = useState(c.notes),
    [reason, setReason] = useState(''),
    [move, toggle] = useState(false);
  const [check, result] = useState('');
  const saved = !!c.version;
  const editing =
    row.status === 'IN_CONSULTATION' || (row.status === 'COMPLETED' && saved);
  const revision = useRef(row.revision);
  const dirty = Object.keys(edits).length > 0 || notes !== c.notes;
  if (!dirty) revision.current = row.revision;
  const stale = dirty && revision.current !== row.revision;
  async function verify(alter = false) {
    result('Checking…');
    try {
      const response = await api<{ result: string }>(
        base + '/check/' + c.entryId,
        'POST',
        { alter },
      );
      result((alter ? 'Test copy · ' : '') + response.result);
    } catch {
      result('Unavailable');
    }
  }
  return (
    <>
      {!!c.alerts.length && (
        <div className="danger">
          ⚠ {flags(c)}
          <small>
            {c.alerts.every((a) => a.ack)
              ? 'Acknowledged'
              : 'Needs acknowledgement'}{' '}
            · Demo rules, not clinically approved
          </small>
          {row.status === 'WAITING' && !row.moved && (
            <button onClick={() => toggle(!move)}>Move first</button>
          )}
          {move && !row.moved && (
            <>
              <input
                aria-label="Reason"
                placeholder="Reason for moving first"
                maxLength={300}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
              />
              <button
                disabled={busy || reason.trim().length < 3}
                onClick={() => act({ kind: 'move', reason })}
              >
                Confirm move
              </button>
            </>
          )}
        </div>
      )}
      <h2>
        {c.name} · {c.age}
      </h2>
      <code>{c.code}</code>
      <p className="pill">
        {saved
          ? `Verified · Version ${c.version}`
          : `Patient reported · ${c.submitted ? 'Draft' : 'Still answering'}`}
      </p>
      {saved && (
        <div className="actions">
          <b>{c.sealed ? '✓ Sealed' : 'Waiting'}</b>
          <button onClick={() => void verify()}>Check record</button>
          {__DESIGN__ && (
            <button onClick={() => void verify(true)}>Test altered copy</button>
          )}
          <output>{check}</output>
        </div>
      )}
      {[...c.lines]
        .sort(
          (a, b) =>
            Number(b.key === 'allergies') - Number(a.key === 'allergies'),
        )
        .map((l) => (
          <div className="line" key={l.key}>
            <span>{l.question}</span>
            {edits[l.key] === undefined ? (
              <strong>{l.english}</strong>
            ) : (
              <input
                aria-label={l.question}
                maxLength={500}
                value={edits[l.key]}
                onChange={(e) => edit({ ...edits, [l.key]: e.target.value })}
              />
            )}
            <details>
              <summary>
                {l.translated
                  ? 'Machine translated · '
                  : l.untranslated
                    ? 'Translation unavailable · '
                    : ''}
                Original
              </summary>
              {l.original}
            </details>
            {editing && (
              <button onClick={() => edit({ ...edits, [l.key]: l.english })}>
                Edit
              </button>
            )}
          </div>
        ))}
      <details className="history">
        <summary>
          Earlier verified visits & versions ({history.data?.length ?? 0})
        </summary>
        {history.isError && <p>History unavailable</p>}
        {history.data?.map((h) => (
          <section key={h.entryId}>
            <h3>
              {h.date?.slice(0, 10)} · v{h.version}
            </h3>
            {h.lines.map((l) => (
              <p key={l.key}>
                {l.question} · {l.english}{' '}
                {l.translated ? '(Machine translated)' : ''}
              </p>
            ))}
            <p>{h.notes}</p>
          </section>
        ))}
      </details>
      {editing ? (
        <>
          <label>
            Doctor notes
            <textarea
              maxLength={1500}
              value={notes}
              onChange={(e) => write(e.target.value)}
            />
          </label>
          {stale && (
            <p>
              New answers arrived.{' '}
              <button
                onClick={() => {
                  edit({});
                  write(c.notes);
                }}
              >
                Reload answers
              </button>
            </p>
          )}
          <button
            className="primary wide"
            disabled={
              busy || stale || c.alerts.some((a) => !a.ack) || (saved && !dirty)
            }
            onClick={() =>
              act({
                kind: 'save',
                revision: row.revision,
                version: c.version,
                notes,
                edits,
              })
            }
          >
            Verify and save
          </button>
        </>
      ) : (
        <p>{c.notes}</p>
      )}
    </>
  );
}
declare const __DESIGN__: boolean;
