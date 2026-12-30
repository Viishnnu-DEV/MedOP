import { useState, useEffect, useRef } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Clock,
  Eye,
  EyeOff,
  LogOut,
  Plus,
  Printer,
  SkipForward,
  Volume2,
  VolumeX,
} from 'lucide-react';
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
import { Dropdown } from './Dropdown';
import './one.css';
type Row = Token & {
  createdAt?: string;
  chart: Chart | null;
  revision: number;
  moved: boolean;
};
const base = '/one/doctor';
const flags = (chart: Chart) =>
  chart.alerts
    .map((a) =>
      a.field === 'sentence'
        ? 'Cannot speak a full sentence'
        : a.field === 'tell'
          ? a.trigger
            ? `${a.value} ("${a.trigger}")`
            : a.value
          : label(a.value),
    )
    .join(' · ');
const waitLabel = (createdAt?: string) => {
  if (!createdAt) return '';
  const mins = Math.max(0, Math.floor((Date.now() - Date.parse(createdAt)) / 60000));
  return `${mins} min`;
};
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
  const [errorMsg, setErrorMsg] = useState(''),
    [showPw, setShowPw] = useState(false),
    [signingIn, setSigningIn] = useState(false),
    [audio, setAudio] = useState<AudioContext>();
  function unlock() {
    if (!window.AudioContext) return;
    const ctx = audio ?? new AudioContext();
    void ctx.resume();
    setAudio(ctx);
  }
  const user = me.data?.user;
  useEffect(() => {
    if (me.isPending) return;
    if (!user && location.pathname !== '/doctor/login') {
      history.replaceState(null, '', '/doctor/login');
    } else if (user && location.pathname === '/doctor/login') {
      history.replaceState(null, '', '/doctor');
    }
  }, [me.isPending, user]);
  const depts = useRead<Dept[]>('/me/departments', user?.role === 'DOCTOR');
  const [choice, pick] = useState('');
  const dept = depts.data?.find((d) => d.id === choice) ?? depts.data?.[0];
  async function logout() {
    try {
      await api('/auth/logout', 'POST');
    } finally {
      qc.clear();
      location.replace('/doctor/login');
    }
  }
  return (
    <div className="doctor">
      <header>
        <strong>
          <span className="brandMark" aria-hidden="true">
            <Plus size={22} />
          </span>
          MediChain OP
        </strong>
        <span className="headerBadge">Demo · Doctor desk</span>
        {user ? (
          <button type="button" onClick={() => void logout()}>
            <LogOut size={18} aria-hidden="true" />
            Sign out
          </button>
        ) : (
          <a className="headerLink" href="/">
            <ArrowLeft size={18} aria-hidden="true" />
            Home
          </a>
        )}
      </header>
      {me.isPending ? (
        <main>
          <p role="status">Checking session…</p>
        </main>
      ) : !user ? (
        <form
          className="panel login"
          onSubmit={async (e) => {
            e.preventDefault();
            if (signingIn) return;
            const data = Object.fromEntries(new FormData(e.currentTarget));
            unlock();
            setErrorMsg('');
            setSigningIn(true);
            try {
              await api('/auth/login', 'POST', data);
              const next = await me.refetch();
              if (next.data?.user) {
                history.replaceState(null, '', '/doctor');
              }
            } catch (err) {
              setErrorMsg(
                (err as Error).message ||
                  'Sign in failed. Check your username and password.',
              );
            } finally {
              setSigningIn(false);
            }
          }}
        >
          <p className="overline">DemoCare Hospital</p>
          <h1>Doctor Login</h1>
          <label>
            Username or Email
            <input
              name="identifier"
              type="text"
              autoComplete="username"
              required
            />
          </label>
          <label>
            Password
            <div className="pwWrap">
              <input
                name="password"
                type={showPw ? 'text' : 'password'}
                autoComplete="current-password"
                required
              />
              <button
                type="button"
                className="pwToggle"
                aria-label={showPw ? 'Hide password' : 'Show password'}
                onClick={() => setShowPw((v) => !v)}
              >
                {showPw ? (
                  <EyeOff size={20} aria-hidden="true" />
                ) : (
                  <Eye size={20} aria-hidden="true" />
                )}
              </button>
            </div>
          </label>
          {errorMsg && (
            <p className="errorText" role="alert">
              <AlertTriangle size={18} aria-hidden="true" />
              {errorMsg}
            </p>
          )}
          <button
            type="submit"
            className="primary wide"
            disabled={signingIn}
          >
            {signingIn ? 'Signing in…' : 'Sign in'}
          </button>
        </form>
      ) : user.role !== 'DOCTOR' ? (
        <main>
          <p role="alert">Only assigned doctors can use this desk.</p>
        </main>
      ) : (
        <>
          <div className="toolbar">
            {depts.data && depts.data.length > 0 && (
              <Dropdown
                label="Department"
                value={dept?.id ?? ''}
                options={depts.data.map((d) => ({ value: d.id, label: d.name }))}
                onChange={(val) => pick(val)}
              />
            )}
            <button
              type="button"
              onClick={() => {
                if (audio) {
                  void audio.close();
                  setAudio(undefined);
                } else unlock();
              }}
            >
              {audio ? (
                <>
                  <Volume2 size={18} aria-hidden="true" />
                  Sound on
                </>
              ) : (
                <>
                  <VolumeX size={18} aria-hidden="true" />
                  Enable sound
                </>
              )}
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
    refetchInterval: 10000,
    retry: false,
  });
  useLive(undefined, dept.id);
  const [id, pick] = useState(''),
    [search, setSearch] = useState(''),
    [filter, setFilter] = useState<'all' | 'emergency' | 'waiting' | 'completed'>('all'),
    [skipping, setSkipping] = useState(false),
    [skipReason, setSkipReason] = useState(''),
    [busy, lock] = useState(false),
    [error, fail] = useState(false);
  const rows = query.data ?? [];
  const waitingCount = rows.filter((r) => r.status === 'WAITING').length;
  const emergencyCount = rows.filter((r) => !!r.chart?.alerts.length && r.status !== 'COMPLETED').length;
  const completedCount = rows.filter((r) => r.status === 'COMPLETED').length;
  const qText = search.trim().toLowerCase();
  const filteredRows = rows.filter((r) => {
    if (filter === 'emergency' && !r.chart?.alerts.length) return false;
    if (filter === 'waiting' && r.status !== 'WAITING') return false;
    if (filter === 'completed' && r.status !== 'COMPLETED') return false;
    if (!qText) return true;
    return (
      r.tokenNumber.toLowerCase().includes(qText) ||
      (r.chart?.code ?? '').toLowerCase().includes(qText) ||
      (r.chart?.name ?? '').toLowerCase().includes(qText)
    );
  });
  const active = filteredRows.filter((r) => r.status !== 'COMPLETED');
  const row =
    rows.find((r) => r.id === id) ??
    active.find((r) => r.status === 'IN_CONSULTATION') ??
    active.find((r) => r.status === 'CALLED') ??
    active[0] ??
    filteredRows[0];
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
          <strong className="dangerHeading">
            <AlertTriangle size={20} aria-hidden="true" />
            EMERGENCY · {r.tokenNumber} · {r.chart?.code} · {flags(r.chart!)}
          </strong>
          {r.chart?.triggerWords && (
            <small>Trigger words: “{r.chart.triggerWords}”</small>
          )}
          <small>Demo rules, not clinically approved</small>
          <div className="actions">
            <button type="button" onClick={() => pick(r.id)}>
              Review
            </button>
            {r.status === 'WAITING' && !r.moved && (
              <button
                type="button"
                className="primary"
                disabled={busy}
                onClick={() => {
                  pick(r.id);
                  void act(base + '/visit/' + r.id, {
                    kind: 'move',
                    reason: 'Emergency alert — see now',
                  });
                }}
              >
                See now
              </button>
            )}
            <button
              type="button"
              disabled={busy}
              onClick={() => {
                pick(r.id);
                void act(base + '/visit/' + r.id, { kind: 'ack' });
              }}
            >
              Acknowledge
            </button>
          </div>
        </div>
      ))}
      {error && (
        <p role="alert">
          Could not save. Refresh the visit and check its status.
        </p>
      )}
      <div className="countsBar" aria-label="Today's counts">
        <div className="countCard">
          <span>Waiting</span>
          <strong>{waitingCount}</strong>
        </div>
        <div className="countCard isEmergency">
          <span>Emergency</span>
          <strong>{emergencyCount}</strong>
        </div>
        <div className="countCard isSuccess">
          <span>Completed</span>
          <strong>{completedCount}</strong>
        </div>
      </div>
      <div className="workspace">
        <aside className="panel">
          <p className="overline">Today’s queue</p>
          <h2>{waitingCount} waiting</h2>
          <button
            type="button"
            className="primary wide"
            disabled={busy || waitingCount === 0}
            onClick={() =>
              void act('/departments/' + dept.id + '/call-next', {})
            }
          >
            Call next
            <ArrowRight size={18} aria-hidden="true" />
          </button>
          <div className="filterRow" role="group" aria-label="Filter queue">
            {(
              [
                ['all', 'All'],
                ['emergency', 'Emergency'],
                ['waiting', 'Waiting'],
                ['completed', 'Completed'],
              ] as const
            ).map(([k, lbl]) => (
              <button
                key={k}
                type="button"
                aria-pressed={filter === k}
                className="filterBtn"
                onClick={() => setFilter(k)}
              >
                {lbl}
              </button>
            ))}
          </div>
          <input
            className="searchInput"
            type="search"
            aria-label="Search by patient ID or name"
            placeholder="Search ID or name…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          {[
            ...active,
            ...filteredRows.filter((r) => r.status === 'COMPLETED'),
          ].map((r) => {
            const isEmerg = !!r.chart?.alerts.length;
            return (
              <button
                key={r.id}
                type="button"
                aria-pressed={row?.id === r.id}
                className={'queue ' + (isEmerg ? 'isEmergency' : '')}
                onClick={() => pick(r.id)}
              >
                <span className="queueTitle">
                  {isEmerg && (
                    <>
                      <AlertTriangle size={16} aria-hidden="true" />
                      EMERGENCY ·{' '}
                    </>
                  )}
                  {r.tokenNumber}
                  {r.chart?.name ? ` · ${r.chart.name}` : ''}
                </span>
                <small>
                  <Clock size={14} aria-hidden="true" />
                  {waitLabel(r.createdAt)} ·{' '}
                  {r.status.replaceAll('_', ' ').toLowerCase()}
                </small>
              </button>
            );
          })}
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
                <div className="calledActions">
                  <button
                    type="button"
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
                  <button
                    type="button"
                    className="wide"
                    disabled={busy}
                    onClick={() => setSkipping((v) => !v)}
                  >
                    <SkipForward size={18} aria-hidden="true" />
                    Skip
                  </button>
                  {skipping && (
                    <div className="skipBox">
                      <input
                        aria-label="Skip reason"
                        placeholder="Reason for skipping (min 3 characters)"
                        maxLength={300}
                        value={skipReason}
                        onChange={(e) => setSkipReason(e.target.value)}
                      />
                      <button
                        type="button"
                        disabled={busy || skipReason.trim().length < 3}
                        onClick={() => {
                          const reason = skipReason.trim();
                          setSkipReason('');
                          setSkipping(false);
                          void act(
                            '/tokens/' + row.id + '/status',
                            { action: 'NO_SHOW', reason },
                            'PATCH',
                          );
                        }}
                      >
                        Confirm skip
                      </button>
                    </div>
                  )}
                </div>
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
    [prescription, setPrescription] = useState(c.prescription ?? ''),
    [reason, setReason] = useState(''),
    [move, toggle] = useState(false);
  const [check, result] = useState('');
  const saved = !!c.version;
  const editing =
    row.status === 'IN_CONSULTATION' || (row.status === 'COMPLETED' && saved);
  const revision = useRef(row.revision);
  const dirty =
    Object.keys(edits).length > 0 ||
    notes !== c.notes ||
    prescription !== (c.prescription ?? '');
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
          <span className="dangerHeading">
            <AlertTriangle size={18} aria-hidden="true" />
            EMERGENCY · {flags(c)}
          </span>
          <small>
            {c.alerts.every((a) => a.ack)
              ? 'Acknowledged'
              : 'Needs acknowledgement'}{' '}
            · Demo rules, not clinically approved
          </small>
          {row.status === 'WAITING' && !row.moved && (
            <>
              <button
                className="primary"
                disabled={busy}
                onClick={() =>
                  act({ kind: 'move', reason: 'Emergency alert — see now' })
                }
              >
                See now
              </button>{' '}
              <button onClick={() => toggle(!move)}>Move first</button>
            </>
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
      {c.changedSinceLast?.length ? (
        <p className="changedBadge">
          Changed since last visit: {c.changedSinceLast.join(', ')}
        </p>
      ) : null}
      {c.summary && (
        <div className="summaryGrid">
          <div className="summaryCard">
            <span>Problem</span>
            <strong>{c.summary.problem}</strong>
          </div>
          <div className="summaryCard">
            <span>Duration</span>
            <strong>{c.summary.duration}</strong>
          </div>
          <div className="summaryCard">
            <span>Allergies</span>
            <strong>{c.summary.allergies}</strong>
          </div>
          <div className="summaryCard">
            <span>Medicines</span>
            <strong>{c.summary.medicines}</strong>
          </div>
        </div>
      )}
      {c.tellText && (
        <div className="unverifiedBox">
          <strong>Patient’s words</strong>
          <span className="unverifiedTag">unverified</span>
          <p>{c.tellText}</p>
          {c.tellEnglish && c.tellEnglish !== c.tellText && (
            <small>English translation: {c.tellEnglish}</small>
          )}
        </div>
      )}
      <p className="pill">
        {saved
          ? `Verified · Version ${c.version}`
          : `Patient reported · ${c.submitted ? 'Draft' : 'Still answering'}`}
      </p>
      {saved && (
        <div className="actions">
          <b className={c.sealed ? 'okText' : 'statusText'}>
            {c.sealed ? (
              <>
                <CheckCircle2 size={18} aria-hidden="true" />
                Sealed
              </>
            ) : (
              'Waiting'
            )}
          </b>
          <button type="button" onClick={() => void verify()}>
            Check record
          </button>
          {__DESIGN__ && (
            <button type="button" onClick={() => void verify(true)}>
              Test altered copy
            </button>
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
        <div className="timeline">
          {history.data?.map((h) => (
            <section key={h.entryId} className="timelineItem">
              <h3>
                {h.date?.slice(0, 10)} · v{h.version}
              </h3>
              {h.lines.map((l) => (
                <div key={l.key}>
                  {l.question} · {l.english}{' '}
                  {l.translated ? '(Machine translated)' : ''}
                  {l.untranslated ? '(Translation unavailable)' : ''}
                  <details>
                    <summary>Original</summary>
                    {l.original}
                  </details>
                </div>
              ))}
              {h.notes && <p><strong>Notes:</strong> {h.notes}</p>}
              {h.prescription && (
                <p><strong>Prescription:</strong> {h.prescription}</p>
              )}
            </section>
          ))}
        </div>
      </details>
      <div className="printable printableSummary">
        <h3>
          Visit Summary · {c.name} ({c.age}) · {row.tokenNumber}
        </h3>
        <p>ID: {c.code}</p>
        {c.summary && (
          <p>
            Problem: {c.summary.problem} · Duration: {c.summary.duration} ·
            Allergies: {c.summary.allergies} · Medicines: {c.summary.medicines}
          </p>
        )}
        {notes && <p>Notes: {notes}</p>}
        {prescription && <p>Prescription: {prescription}</p>}
      </div>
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
          <label>
            Prescription
            <textarea
              maxLength={1500}
              value={prescription}
              onChange={(e) => setPrescription(e.target.value)}
            />
          </label>
          {stale && (
            <p>
              New answers arrived.{' '}
              <button
                type="button"
                onClick={() => {
                  edit({});
                  write(c.notes);
                  setPrescription(c.prescription ?? '');
                }}
              >
                Reload answers
              </button>
            </p>
          )}
          <div className="actions">
            <button
              type="button"
              className="primary"
              disabled={
                busy ||
                stale ||
                c.alerts.some((a) => !a.ack) ||
                (saved && !dirty)
              }
              onClick={() =>
                act({
                  kind: 'save',
                  revision: row.revision,
                  version: c.version,
                  notes,
                  prescription,
                  edits,
                })
              }
            >
              Verify and save
            </button>
            <button type="button" onClick={() => window.print()}>
              <Printer size={18} aria-hidden="true" />
              Print summary
            </button>
          </div>
        </>
      ) : (
        <>
          {c.notes && <p>{c.notes}</p>}
          {c.prescription && (
            <p>
              <strong>Prescription:</strong> {c.prescription}
            </p>
          )}
          {saved && (
            <button type="button" onClick={() => window.print()}>
              <Printer size={18} aria-hidden="true" />
              Print summary
            </button>
          )}
        </>
      )}
    </>
  );
}
declare const __DESIGN__: boolean;
