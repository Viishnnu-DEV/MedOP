import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ayushSystems,
  vitalFields,
  type VisitItem,
  type VisitView,
} from '@medichain/shared';
import { api } from '../api/client';
import { useOnline } from '../components/useOnline';
import { Modal } from '../components/ui';
import { DocumentSection } from './patient/Documents';
import { Proof } from '../components/Wallet';
import './visit.css';

type Props = { department: string; number: string; doctorToken?: string };
export function Visit(props: Props) {
  const [open, set] = useState(false);
  return (
    <>
      <button
        className="secondary"
        aria-haspopup="dialog"
        onClick={() => set(true)}
      >
        {props.doctorToken ? 'Review visit' : 'Vitals & escalation'}
      </button>
      {open &&
        createPortal(
          <Modal title={`Visit · ${props.number}`} close={() => set(false)}>
            <Workspace {...props} close={() => set(false)} />
          </Modal>,
          document.body,
        )}
    </>
  );
}
type Save = (data: object) => void;
function Review({
  item,
  editable,
  save,
}: {
  item: VisitItem;
  editable: boolean;
  save: Save;
}) {
  const vital = vitalFields.find(([key]) => key === item.key);
  const numeric = !!vital || item.key === 'answer-6';
  return (
    <form
      className="visit-item"
      data-action={item.key}
      autoComplete="off"
      onSubmit={(e) => {
        e.preventDefault();
        save({
          kind: 'verify',
          key: item.key,
          value: new FormData(e.currentTarget).get('value'),
        });
      }}
    >
      <div>
        <strong>{item.label}</strong> {item.unit}
        <small>
          {item.source === 'Doctor Verified'
            ? '✓ Doctor Verified'
            : `${item.source} · Unverified`}
        </small>
        {item.original !== item.value && (
          <small>
            Original · {vital ? 'Hospital Record' : 'Patient Reported'}:{' '}
            {item.original}
          </small>
        )}
      </div>
      {editable ? (
        <>
          {item.key === 'ayush-system' ? (
            <select
              aria-label={item.label}
              name="value"
              defaultValue={item.value}
            >
              {ayushSystems.map((system) => (
                <option key={system}>{system}</option>
              ))}
            </select>
          ) : (
            <input
              key={item.value}
              aria-label={item.label}
              required
              name="value"
              defaultValue={item.value}
              maxLength={500}
              type={numeric ? 'number' : 'text'}
              min={vital?.[3] ?? 0}
              max={vital?.[4] ?? 10}
              step={vital?.[5] ?? 1}
            />
          )}
          <button
            type="submit"
            className="secondary"
            aria-label={`Verify ${item.label}`}
          >
            Verify
          </button>
        </>
      ) : (
        <span>{item.value}</span>
      )}
    </form>
  );
}
export function Vitals({ save }: { save: Save }) {
  const [error, set] = useState('');
  return (
    <form
      data-action="vitals"
      autoComplete="off"
      onSubmit={(e) => {
        e.preventDefault();
        const entries = [...new FormData(e.currentTarget).entries()].filter(
          ([, v]) => v !== '',
        );
        const values = Object.fromEntries(
          entries.map(([k, v]) => [k, Number(v)]),
        );
        if (!entries.length) return set('Enter at least one measurement.');
        if (
          ('systolic' in values || 'diastolic' in values) &&
          !(Number(values.systolic) > Number(values.diastolic))
        )
          return set('Enter both BP values, systolic above diastolic.');
        set('');
        save({ kind: 'vitals', values });
      }}
    >
      <h3>Record vitals</h3>
      <p>
        Hospital Record · Use fictional measurements only. Leave unmeasured
        fields blank.
      </p>
      <div className="visit-fields">
        {vitalFields.map(([key, label, unit, min, max, step]) => (
          <label key={key}>
            {label} · {unit}
            <input
              aria-label={label}
              name={key}
              type="number"
              inputMode="decimal"
              min={min}
              max={max}
              step={step}
              placeholder={`${min}–${max}`}
            />
          </label>
        ))}
      </div>
      {error && <p role="alert">{error}</p>}
      <button>Save vitals</button>
    </form>
  );
}
function Workspace({
  department,
  number,
  doctorToken,
  close,
}: Props & { close: () => void }) {
  const online = useOnline(),
    client = useQueryClient();
  const [date] = useState(() => new Date().toISOString().slice(0, 10));
  const path = `/visits/${department}/${encodeURIComponent(number)}?date=${date}`;
  const query = useQuery({
    queryKey: [path],
    queryFn: () => api<VisitView>(path),
    retry: false,
    gcTime: 0,
    refetchInterval: 5000,
  });
  const view = query.data;
  const [message, set] = useState('');
  const dirty = useRef(new Set<string>());
  const write = useMutation({
    networkMode: 'always',
    gcTime: 0,
    mutationFn: (data: object) => api(path, 'POST', data),
    onSuccess: async (_result, data) => {
      if ('kind' in data)
        dirty.current.delete(String('key' in data ? data.key : data.kind));
      await client.invalidateQueries();
      set('Saved to the private visit record.');
    },
  });
  const complete = useMutation({
    networkMode: 'always',
    mutationFn: () =>
      api(`/tokens/${doctorToken}/status`, 'PATCH', { action: 'COMPLETED' }),
    onSuccess: () => {
      close();
      void client.invalidateQueries();
    },
  });
  useEffect(() => {
    if (!online || query.error) dirty.current.clear();
  }, [online, query.error]);
  if (!online)
    return <p role="alert">Reconnect to access the private visit.</p>;
  if (query.error)
    return (
      <p role="alert">
        Visit unavailable. Check today’s assignment and questionnaire and
        care-team permissions.{' '}
        <button onClick={() => void query.refetch()}>Retry</button>
      </p>
    );
  if (!view) return <p role="status">Opening private visit…</p>;
  const save: Save = (data) => {
    set('');
    write.mutate({ ...data, revision: view.revision });
  };
  const editable = !!doctorToken && view.status === 'IN_CONSULTATION';
  const flags = view.items.filter((i) => i.flagged);
  const allergies = view.items.find((i) => i.key === 'answer-10');
  return (
    <div className="visit-work">
      <div className="visit-banner">
        <small>
          Demo data · {view.status.replaceAll('_', ' ')} ·{' '}
          {view.escalated ? 'Order adjusted' : 'Queue visit'}
        </small>
        {doctorToken && (
          <>
            <p>
              <strong>Allergies:</strong>{' '}
              {allergies
                ? `${allergies.value} · ${allergies.source}${allergies.source === 'Doctor Verified' ? '' : ' · Unverified'}`
                : 'Not recorded'}
            </p>
            {flags.length ? (
              <div className="urgent">
                <strong>
                  ⚠ Patient Reported · Demo rules, not clinically approved
                </strong>
                {flags.map((f) => (
                  <div key={f.key}>
                    {f.label} ·{' '}
                    {f.acknowledged
                      ? 'Acknowledged'
                      : 'Awaiting acknowledgement'}
                  </div>
                ))}
              </div>
            ) : (
              <p>Screening: no alerts recorded</p>
            )}
          </>
        )}
        {message && <p role="status">{message}</p>}
        {(write.error || complete.error) && (
          <p role="alert">
            Could not save. Check values and access, then reopen the visit.
          </p>
        )}
      </div>
      <fieldset
        disabled={write.isPending || complete.isPending}
        onInput={(event) => {
          set('');
          const form = (event.target as HTMLElement).closest('form');
          if (form?.dataset.action) dirty.current.add(form.dataset.action);
        }}
      >
        {view.canMove && (
          <details>
            <summary>Move ahead in queue</summary>
            <form
              data-action="move"
              onSubmit={(e) => {
                e.preventDefault();
                save({
                  kind: 'move',
                  reason: new FormData(e.currentTarget).get('reason'),
                });
              }}
            >
              <p>
                This changes the call order. The reason stays in the private
                record.
              </p>
              <label>
                Reason for escalation
                <textarea
                  name="reason"
                  autoComplete="off"
                  minLength={3}
                  maxLength={500}
                  required
                />
              </label>
              <button>Confirm escalation</button>
            </form>
          </details>
        )}
        {!doctorToken && <Vitals key={view.revision} save={save} />}
        <h3>{doctorToken ? 'Intake & vitals' : 'Latest measurements'}</h3>
        {doctorToken && !editable && (
          <p>Start the consultation on the queue to edit or verify items.</p>
        )}
        {view.items.length === 0 && <p>No items recorded.</p>}
        {view.items.map((item) => (
          <Review key={item.key} item={item} editable={editable} save={save} />
        ))}
        {editable && (
          <form
            data-action="notes"
            autoComplete="off"
            onSubmit={(e) => {
              e.preventDefault();
              save({
                kind: 'notes',
                ...Object.fromEntries(new FormData(e.currentTarget)),
              });
            }}
          >
            <h3>Doctor notes</h3>
            <div className="visit-fields">
              <label>
                Assessment
                <textarea
                  name="assessment"
                  required
                  defaultValue={view.assessment}
                  maxLength={500}
                />
              </label>
              <label>
                Follow-up
                <textarea
                  name="followUp"
                  required
                  defaultValue={view.followUp}
                  maxLength={500}
                />
              </label>
            </div>
            <button>Save notes</button>
          </form>
        )}
        {editable && view.assessment && (
          <Proof
            key={view.revision}
            revision={view.revision}
            path={`/wallet/notes/${doctorToken}`}
            label="Check doctor signature"
          />
        )}
        {doctorToken && (
          <details className="doc-attach">
            <summary>Scans & documents</summary>
            <DocumentSection tokenId={doctorToken} canUpload={false} />
          </details>
        )}
        <h3>Visit timeline</h3>
        {!view.history.length && <p>No entries yet.</p>}
        {view.history.map((event, i) => (
          <p className="visit-event" key={i}>
            <time>{new Date(event.at).toLocaleTimeString()}</time> ·{' '}
            <strong>{event.action}</strong> · {event.detail}
          </p>
        ))}
        {editable && (
          <button
            onClick={() => {
              if (
                dirty.current.size &&
                !window.confirm(
                  'Discard unsaved changes and complete this visit?',
                )
              )
                return;
              complete.mutate();
            }}
          >
            Complete visit
          </button>
        )}
      </fieldset>
    </div>
  );
}
