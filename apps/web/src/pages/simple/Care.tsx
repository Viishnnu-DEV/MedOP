import { useEffect, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { StaffAlert, VisitView } from '@medichain/shared';
import {
  api,
  type Dept,
  type Token,
  useLive,
  useRead,
  useWrite,
} from '../../api/client';
import { Icon } from '../../components/Visual';
import { useOnline } from '../../components/useOnline';
import { Vitals } from '../Visit';
import { Brand } from './Checkin';
import { toggleMode } from './mode';

function usePrivate<T>(path: string, interval = 4000) {
  return useQuery({
    queryKey: [path],
    queryFn: () => api<T>(path),
    retry: false,
    refetchInterval: interval,
    refetchIntervalInBackground: true,
    gcTime: 0,
  });
}
function Subscribe({ id }: { id: string }) {
  useLive(undefined, id);
  return null;
}
const pathFor = (department: string, number: string, date: string) =>
  `/visits/${department}/${encodeURIComponent(number)}?date=${date}`;
function NurseActions({ alert }: { alert: StaffAlert }) {
  const [panel, open] = useState('');
  const path = pathFor(
    alert.departmentId,
    alert.tokenNumber,
    alert.raisedAt.slice(0, 10),
  );
  const view = usePrivate<VisitView>(path);
  const change = useWrite();
  const save = (fields: object) =>
    change.mutate(
      { path, data: { ...fields, revision: view.data?.revision } },
      { onSuccess: () => open('') },
    );
  return (
    <>
      <div className="opActions">
        {!alert.acknowledgedAt && (
          <button
            className="primary"
            disabled={change.isPending}
            onClick={() =>
              change.mutate({ path: `/intake/alerts/${alert.id}/acknowledge` })
            }
          >
            ✓ Acknowledge
          </button>
        )}
        <button
          disabled={!view.data || !!view.error}
          aria-expanded={panel === 'vitals'}
          onClick={() => open(panel === 'vitals' ? '' : 'vitals')}
        >
          <Icon name="queue" />
          Record vitals
        </button>
        <button
          disabled={!view.data?.canMove || !!view.error}
          aria-expanded={panel === 'move'}
          onClick={() => open(panel === 'move' ? '' : 'move')}
        >
          ↑ Move ahead
        </button>
      </div>
      {view.error ? (
        <p role="alert">Visit unavailable. Check access.</p>
      ) : (
        <fieldset disabled={change.isPending}>
          {panel === 'vitals' && <Vitals save={save} />}
          {panel === 'move' && view.data?.canMove && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                save({
                  kind: 'move',
                  reason: new FormData(e.currentTarget).get('reason'),
                });
              }}
            >
              <label>
                Reason for moving ahead
                <input
                  name="reason"
                  autoComplete="off"
                  minLength={3}
                  maxLength={500}
                  required
                />
              </label>
              <button className="primary">Confirm move</button>
            </form>
          )}
        </fieldset>
      )}
      {change.error && (
        <p role="alert">Could not save. Check the visit and try again.</p>
      )}
      {change.isSuccess && <p role="status">✓ Saved</p>}
    </>
  );
}
function Nurse({ alerts }: { alerts: StaffAlert[] }) {
  const [sound, enable] = useState(false);
  const audio = useRef<AudioContext>();
  const heard = useRef(new Set<string>());
  const fresh = alerts.filter((a) => !a.acknowledgedAt);
  useEffect(
    () => () => {
      void audio.current?.close();
    },
    [],
  );
  useEffect(() => {
    const ctx = audio.current;
    if (!sound || !ctx || !fresh.some((a) => !heard.current.has(a.id))) return;
    for (const a of fresh) heard.current.add(a.id);
    for (const [i, hz] of [660, 880].entries()) {
      const osc = ctx.createOscillator(),
        gain = ctx.createGain(),
        at = ctx.currentTime + i * 0.23;
      osc.frequency.value = hz;
      gain.gain.setValueAtTime(0.15, at);
      gain.gain.exponentialRampToValueAtTime(0.001, at + 0.3);
      osc.connect(gain).connect(ctx.destination);
      osc.start(at);
      osc.stop(at + 0.31);
    }
  }, [sound, fresh]);
  return (
    <main className="opCare nurse">
      <div className="opRow">
        <h1>Nurse alerts</h1>
        <button
          aria-pressed={sound}
          onClick={async () => {
            if (sound) return enable(false);
            try {
              audio.current ??= new AudioContext();
              await audio.current.resume();
              enable(true);
            } catch {
              enable(false);
            }
          }}
        >
          <Icon name="queue" />
          {sound ? 'Sound on' : 'Enable sound'}
        </button>
      </div>
      <p role="status">{fresh.length} new · Assigned departments only</p>
      {!alerts.length && (
        <div className="opPanel">No active screening alerts</div>
      )}
      {alerts.map((a) => (
        <div className="opPanel" key={a.id}>
          <div className="opRow">
            <h2>{a.tokenNumber}</h2>
            <small>
              {a.department} · {new Date(a.raisedAt).toLocaleTimeString()}
            </small>
          </div>
          <div
            className={a.acknowledgedAt ? 'opAck' : 'opUrgent'}
            role={a.acknowledgedAt ? 'status' : 'alert'}
          >
            {a.acknowledgedAt ? '✓ Acknowledged' : '⚠ Attention needed'} ·{' '}
            {a.question} Yes
          </div>
          <p>
            Patient reported · {a.acknowledgedAt ? 'Response in ' : ''}
            {a.seconds}s
            {!a.acknowledgedAt && a.reminders
              ? ` · Reminder ${a.reminders}`
              : ''}
          </p>
          <NurseActions alert={a} />
        </div>
      ))}
    </main>
  );
}
function FormProof({
  token,
  state,
}: {
  token: string;
  state: VisitView['formState'];
}) {
  const check = useMutation({
    mutationFn: () => api<{ result: string }>(`/simple/verify/${token}`),
    gcTime: 0,
  });
  const result = check.error ? 'Unavailable' : check.data?.result;
  return (
    <div className="opProof">
      <Icon name="shield" />
      <span>
        {state === 'protected' && (!result || result === 'Unchanged')
          ? 'Record protected'
          : 'Submitted form'}
      </span>
      <button disabled={check.isPending} onClick={() => check.mutate()}>
        Verify
      </button>
      <b role="status">
        {check.isPending
          ? 'Checking…'
          : (result ?? (state === 'pending' ? 'Pending' : ''))}
      </b>
    </div>
  );
}
function Summary({ ticket }: { ticket: Token }) {
  const view = usePrivate<VisitView>(
    pathFor(ticket.departmentId, ticket.tokenNumber, ticket.serviceDate),
  );
  const data = view.data;
  if (view.error)
    return <p>Private details unavailable. Check consent and assignment.</p>;
  if (!data) return <p>Opening summary…</p>;
  const find = (key: string) => data.items.find((i) => i.key === key);
  const vitals = data.items.filter(
    (i) => !i.key.startsWith('answer-') && !i.key.startsWith('ayush-'),
  );
  const flags = data.items.filter((i) => i.flagged);
  const allergy = find('answer-10');
  return (
    <>
      <div className="opRow">
        <h2>
          {data.profile
            ? `${data.profile.name} · ${data.profile.age} years`
            : 'Visit summary'}
        </h2>
        <small>
          Updated {new Date(view.dataUpdatedAt).toLocaleTimeString()}
        </small>
      </div>
      {flags.map((item) => (
        <div className="opUrgent" role="alert" key={item.key}>
          ⚠ {item.label} · Yes ·{' '}
          {item.acknowledged ? 'Acknowledged' : 'Awaiting acknowledgement'}
        </div>
      ))}
      <div className="opAllergy">
        <b>Allergies</b> · {allergy?.value ?? 'Not provided'}
        {allergy && ` · ${allergy.source}`}
      </div>
      <h3>Patient answers</h3>
      {data.profile && !data.formState && <p role="status">Form in progress</p>}
      <dl>
        {[7, 5, 6, 8, 9].map((index, i) => {
          const field = find(`answer-${index}`);
          return (
            <div key={index}>
              <dt>
                {
                  [
                    'Main problem',
                    'Body area',
                    'Pain / 10',
                    data.profile ? 'Duration' : 'History',
                    'Medicines',
                  ][i]
                }
              </dt>
              <dd>
                {field?.value ?? 'Not provided'}
                {field?.source === 'Doctor Verified' && ' · Doctor verified'}
              </dd>
            </div>
          );
        })}
      </dl>
      <h3>Vitals</h3>
      {vitals.length ? (
        <div className="opActions">
          {vitals.map((v) => (
            <span key={v.key}>
              {v.label}{' '}
              <b>
                {v.value} {v.unit}
              </b>
            </span>
          ))}
        </div>
      ) : (
        <p>Not yet recorded</p>
      )}
      {data.profile && data.formState && (
        <FormProof
          key={data.formState}
          token={ticket.id}
          state={data.formState}
        />
      )}
    </>
  );
}
function Doctor({
  department,
  alerts,
}: {
  department: Dept;
  alerts: StaffAlert[];
}) {
  const [picked, pick] = useState('');
  const queue = usePrivate<Token[]>(`/departments/${department.id}/queue`);
  const rows = (queue.data ?? []).filter((t) =>
    ['WAITING', 'CALLED', 'IN_CONSULTATION'].includes(t.status),
  );
  const selected =
    rows.find((t) => t.id === picked) ??
    rows.find((t) => t.status !== 'WAITING') ??
    rows[0];
  const change = useWrite();
  const call = () =>
    change.mutate(
      { path: `/departments/${department.id}/call-next` },
      { onSuccess: (t) => pick((t as Token).id) },
    );
  const advance = (action: string) =>
    change.mutate({
      path: `/tokens/${selected!.id}/status`,
      method: 'PATCH',
      data: { action },
    });
  if (queue.error)
    return (
      <p role="alert">
        Queue unavailable. Check your connection and assignment.
      </p>
    );
  return (
    <div className="opSplit">
      <div className="opPanel opQueue">
        <h2>Queue</h2>
        <p>{rows.filter((t) => t.status === 'WAITING').length} waiting</p>
        {!rows.length && (
          <p>{queue.isPending ? 'Loading…' : 'No active tickets'}</p>
        )}
        <div>
          {rows.map((t) => {
            const flagged = alerts.some(
              (a) =>
                a.departmentId === department.id &&
                a.tokenNumber === t.tokenNumber,
            );
            return (
              <button
                key={t.id}
                aria-pressed={t.id === selected?.id}
                onClick={() => pick(t.id)}
              >
                <b>{t.tokenNumber}</b>
                <small>{t.status.replaceAll('_', ' ')}</small>
                {flagged && <span className="opFlag">⚠ Alert</span>}
              </button>
            );
          })}
        </div>
      </div>
      <div className="opPanel">
        {selected ? (
          <>
            <div className="opMeta">
              <Icon name="ticket" />
              {selected.tokenNumber} · {selected.status.replaceAll('_', ' ')}
            </div>
            <Summary key={selected.id} ticket={selected} />
          </>
        ) : (
          <h2>No patient selected</h2>
        )}
        {change.error && (
          <p role="alert">Could not update this ticket. Check the queue.</p>
        )}
        <div className="opActions opSticky">
          <button
            className="primary"
            disabled={
              change.isPending ||
              department.paused ||
              !rows.some((t) => t.status === 'WAITING')
            }
            onClick={call}
          >
            <Icon name="queue" />
            Call next
          </button>
          <button
            disabled={change.isPending || selected?.status !== 'CALLED'}
            onClick={() => advance('IN_CONSULTATION')}
          >
            ▷ Start
          </button>
          <button
            disabled={
              change.isPending || selected?.status !== 'IN_CONSULTATION'
            }
            onClick={() => advance('COMPLETED')}
          >
            ✓ Complete
          </button>
        </div>
      </div>
    </div>
  );
}
export function Care({ nurse }: { nurse: boolean }) {
  const qc = useQueryClient(),
    online = useOnline();
  const departments = useRead<Dept[]>('/me/departments', true, true);
  const [dept, select] = useState('');
  const current =
    departments.data?.find((d) => d.id === dept) ?? departments.data?.[0];
  const feed = usePrivate<StaffAlert[]>('/intake/alerts');
  return (
    <div className="opSimple">
      <div className="opBar">
        <Brand />
        <small>Synthetic data only</small>
        <button className="plain" onClick={toggleMode}>
          Advanced
        </button>
        <button
          className="plain"
          onClick={async () => {
            await api('/auth/logout', 'POST');
            qc.clear();
            location.replace('/login');
          }}
        >
          Sign out
        </button>
      </div>
      {departments.data?.map((d) => (
        <Subscribe key={d.id} id={d.id} />
      ))}
      {(!online || departments.error || feed.error) && (
        <p role="alert">Live alerts unavailable. Check with staff directly.</p>
      )}
      {online &&
        !departments.error &&
        (nurse ? (
          feed.data && !feed.error ? (
            <Nurse alerts={feed.data} />
          ) : (
            !feed.error && <p>Checking alerts…</p>
          )
        ) : (
          <main className="opCare">
            <div className="opRow">
              <h1>Doctor desk</h1>
              {current && (
                <label>
                  Department
                  <select
                    aria-label="Department"
                    value={current.id}
                    onChange={(e) => select(e.target.value)}
                  >
                    {departments.data?.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.name}
                      </option>
                    ))}
                  </select>
                </label>
              )}
            </div>
            {current ? (
              <Doctor
                key={current.id}
                department={current}
                alerts={feed.error ? [] : (feed.data ?? [])}
              />
            ) : (
              <p>
                {departments.isPending ? 'Loading…' : 'No assigned department'}
              </p>
            )}
          </main>
        ))}
    </div>
  );
}
