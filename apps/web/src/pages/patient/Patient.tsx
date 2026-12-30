import {
  StatusPill,
  EmptyState,
  Stepper,
  Card as Ticket,
} from '../../components/ui';
import { useEffect, useLayoutEffect } from 'react';
import { Profiles, Aftercare } from './Extras';
import { advanced } from '../simple/mode';
import { tr } from '../../i18n';
import { useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import {
  useLive,
  useRead,
  useWrite,
  type Hospital,
  type Dept,
  type Token,
} from '../../api/client';
import { Field, Info, qrNote, values } from '../../components/common';
import { DeskTitle, Icon, Segments } from '../../components/Visual';
const historyViews = ['All visits', 'Active', 'Past'] as const;
const activeStatus = (s: string) =>
  ['WAITING', 'CALLED', 'IN_CONSULTATION'].includes(s);
export function Patient({ account }: { account: string }) {
  const destination = useLocation().state;
  const today = new Date().toISOString().slice(0, 10);
  const [check] = useState(() => {
    const poster =
      destination ?? JSON.parse(sessionStorage.getItem('checkIn') ?? 'null');
    const draft = JSON.parse(sessionStorage.getItem('visitDraft') ?? 'null');
    return (
      poster ??
      (draft?.account === account && draft?.day === today ? draft : null)
    );
  });
  const [hospital, setHospital] = useState<string>(check?.hospitalId ?? ''),
    [dept, setDept] = useState<string>(check?.id ?? ''),
    [dependentId, select] = useState<string>(
      advanced ? (check?.dependentId ?? '') : '',
    );
  useEffect(() => {
    sessionStorage.removeItem('checkIn');
  }, []);
  // Commit the selection before a same-tab reload can interrupt a passive effect.
  useLayoutEffect(() => {
    if (hospital || dependentId)
      sessionStorage.setItem(
        'visitDraft',
        JSON.stringify({
          account,
          day: today,
          hospitalId: hospital,
          id: dept,
          dependentId,
        }),
      );
    else sessionStorage.removeItem('visitDraft');
  }, [account, today, hospital, dept, dependentId]);
  const hospitals = useRead<Hospital[]>('/hospitals'),
    departments = useRead<Dept[]>(
      `/hospitals/${hospital}/departments`,
      !!hospital,
    ),
    history = useRead<Token[]>('/me/tokens', true, true);
  const write = useWrite(),
    go = useNavigate();
  const [view, setView] = useState<(typeof historyViews)[number]>('All visits');
  const ready = departments.data?.some(
    (d) => d.id === dept && d.tokenIssuanceOpen,
  );
  const current = history.data?.filter(
    (t) => activeStatus(t.status) && t.serviceDate === today,
  );
  const visits = history.data?.filter(
    (t) =>
      view === 'All visits' || (view === 'Active') === activeStatus(t.status),
  );
  return (
    <>
      <DeskTitle
        label="Patient desk"
        title="Plan your visit"
        detail="Choose where you’re going, then keep your token close."
        icon="ticket"
      />
      <Link
        className="permission-entry"
        to="/permissions"
        state={{ hospital, dependentId }}
      >
        <Icon name="shield" />
        {tr('Manage permissions')}
        <Icon name="arrow" />
      </Link>
      {!!current?.length && (
        <div className="current-visits" aria-live="polite">
          {current.map((t) => (
            <Link key={t.id} to={`/tokens/${t.id}`}>
              <Icon name="ticket" />
              <strong>{t.tokenNumber}</strong>
              <StatusPill status={t.status} />
              <span>
                {tr('Open live queue')} <Icon name="arrow" />
              </span>
            </Link>
          ))}
        </div>
      )}
      <div className="patient-grid">
        <section id="visit">
          <p className="section-kicker">Check-in</p>
          <h2>{tr('Request a token')}</h2>
          <div className="visit-progress">
            <span aria-live="polite">
              {tr(
                !hospital
                  ? 'Select a hospital'
                  : !ready
                    ? 'Select a department'
                    : 'Request token',
              )}
            </span>
            <progress
              value={ready ? 3 : hospital ? 2 : 1}
              max={3}
              aria-label={tr('Plan a visit')}
            />
          </div>
          {advanced && <Profiles select={select} id={dependentId} />}
          <label>
            {tr('Hospital')}

            <select
              value={hospital}
              onChange={(e) => {
                setHospital(e.target.value);
                setDept('');
              }}
            >
              <option value="">{tr('Select a hospital')}</option>
              {hospitals.data?.map((h) => (
                <option key={h.id} value={h.id}>
                  {h.name}
                </option>
              ))}
            </select>
          </label>
          <Info pending={hospitals.isPending} error={hospitals.error} />
          {hospital && (
            <>
              <label>
                {tr('Department')}

                <select value={dept} onChange={(e) => setDept(e.target.value)}>
                  <option value="">{tr('Select a department')}</option>
                  {departments.data?.map((d) => (
                    <option
                      disabled={!d.tokenIssuanceOpen}
                      key={d.id}
                      value={d.id}
                    >
                      {d.name} · {tr(d.tokenIssuanceOpen ? 'Open' : 'Closed')}
                    </option>
                  ))}
                </select>
              </label>
              <Info pending={departments.isPending} error={departments.error} />
            </>
          )}
          <p>
            {tr(
              'This token is subject to hospital rules and does not guarantee a consultation at an exact time.',
            )}
          </p>
          <button
            disabled={!ready || write.isPending}
            onClick={() =>
              write.mutate(
                {
                  path: '/tokens',
                  data: {
                    hospitalId: hospital,
                    departmentId: dept,
                    dependentId: dependentId || undefined,
                  },
                },
                {
                  onSuccess: (data) => {
                    const t = data as Token;
                    sessionStorage.removeItem('visitDraft');
                    sessionStorage.setItem(
                      'pass',
                      JSON.stringify({ id: t.id, qr: t.qrImage }),
                    );
                    go(`/tokens/${t.id}`);
                  },
                },
              )
            }
          >
            {tr('Request token')}
          </button>
          {(hospital || dependentId) && (
            <button
              className="secondary"
              disabled={write.isPending}
              onClick={() => {
                setHospital('');
                setDept('');
                select('');
              }}
            >
              {tr('Start over')}
            </button>
          )}
          <Info error={write.error} />
        </section>
        <section id="history">
          <p className="section-kicker">Visit library</p>
          <h2>{tr('Your tokens')}</h2>
          <Segments
            label="Filter token history"
            items={historyViews}
            value={view}
            onChange={setView}
          />
          <Info pending={history.isPending} error={history.error} />
          {visits?.length === 0 && (
            <EmptyState kind="token">
              {view === 'All visits'
                ? tr('No visits yet.')
                : `No ${view.toLowerCase()} visits.`}
            </EmptyState>
          )}
          <ul className="visit-list">
            {visits?.map((t) => (
              <li key={t.id}>
                <Link to={`/tokens/${t.id}`}>
                  {t.tokenNumber}
                  <Icon name="arrow" />
                </Link>
                <small>{t.serviceDate}</small>
                <StatusPill status={t.status} />
              </li>
            ))}
          </ul>
        </section>
      </div>
    </>
  );
}
export function Card() {
  const { id } = useParams(),
    saved = JSON.parse(sessionStorage.getItem('pass') ?? 'null'),
    [qr, setQr] = useState<string | undefined>(
      saved?.id === id ? saved.qr : undefined,
    );
  const query = useRead<Token>(`/tokens/${id}`, true, true),
    write = useWrite(),
    t = query.data;
  useLive(id);
  useEffect(() => {
    if (!t) return;
    if (!activeStatus(t.status)) {
      if (saved?.id === id) sessionStorage.removeItem('pass');
      setQr(undefined);
    } else if (qr)
      sessionStorage.setItem(
        'pass',
        JSON.stringify({
          id,
          qr,
          number: t.tokenNumber,
          date: t.serviceDate,
          status: t.status,
          time: query.dataUpdatedAt,
        }),
      );
  }, [t, qr, id, query.dataUpdatedAt, saved?.id]);
  return (
    <>
      <Link to="/desk">{tr('Back to desk')}</Link>
      <DeskTitle
        label="Visit pass"
        title="Digital token"
        detail="Your token, queue position and QR code in one place."
        icon="ticket"
      />
      <Info pending={query.isPending} error={query.error} />
      {t && (activeStatus(t.status) || t.status === 'COMPLETED') && (
        <nav aria-label="Visit tools" className="visit-tools">
          {t && activeStatus(t.status) && (
            <Link className="permission-entry" to={`/intake/${t.id}`}>
              {tr('Visit questionnaire')} →
            </Link>
          )}
          {advanced && t?.status === 'IN_CONSULTATION' && (
            <Link className="permission-entry" to={`/verify-visit/${t.id}`}>
              Verify visit →
            </Link>
          )}
          {advanced && t && activeStatus(t.status) && (
            <Link className="permission-entry" to={`/documents/${t.id}`}>
              {tr('Private scans')} →
            </Link>
          )}
          {advanced && (
            <Link className="permission-entry" to={`/exchange/${t.id}`}>
              AYUSH &amp; FHIR export →
            </Link>
          )}
        </nav>
      )}
      {t && (
        <Ticket className="digital-pass" data-called={t.status === 'CALLED'}>
          <div className="foil">
            <div>
              <p className="section-kicker">
                Outpatient token · {t.serviceDate}
              </p>
              <p className="number">{t.tokenNumber}</p>
              <h2>
                {t.department} · {t.hospital}
              </h2>
              <p>{t.dependent}</p>
              <StatusPill status={t.status} />
            </div>
            {qr && (
              <img
                src={qr}
                width="192"
                height="192"
                alt="Scannable reference for this token"
              />
            )}
          </div>
          <div aria-live="polite">
            {['WAITING', 'CALLED', 'IN_CONSULTATION', 'COMPLETED'].includes(
              t.status,
            ) && (
              <Stepper
                steps={['Waiting', 'Called', 'Consultation', 'Complete'].map(
                  tr,
                )}
                index={[
                  'WAITING',
                  'CALLED',
                  'IN_CONSULTATION',
                  'COMPLETED',
                ].indexOf(t.status)}
              />
            )}
            {activeStatus(t.status) && (
              <div className="road">
                <span>
                  {tr('Now serving')}
                  <b>{t.serving ?? '—'}</b>
                </span>
                <span key={t.ahead}>
                  {tr('Ahead of you')}: {t.ahead}
                </span>
                <span>
                  {tr('You')}
                  <b>{tr(t.status === 'CALLED' ? 'Called' : 'Here')}</b>
                </span>
              </div>
            )}
            <p>
              {t.range
                ? `${tr('Estimated wait')}: ${t.range.min}–${t.range.max} ${tr('minutes')} (${tr(t.confidence === 'medium' ? 'medium confidence' : 'low confidence')})`
                : tr('No wait estimate available.')}
            </p>
          </div>
          <p>{tr('Approximate — actual time may vary.')}</p>
          <p>
            {tr('Last updated')}:{' '}
            {new Date(query.dataUpdatedAt).toLocaleTimeString()}
          </p>

          <p>{tr(qrNote)}</p>
          {t.hospitalNumber && (
            <details className="hospital-number">
              <summary>Hospital ID for reception</summary>
              <code>{t.hospitalNumber}</code>
              <p>
                Use only at {t.hospital}. This is separate from your queue
                number.
              </p>
            </details>
          )}
          <Aftercare t={t} />
          <p>
            {tr(
              'This token is subject to hospital rules and does not guarantee a consultation at an exact time.',
            )}
          </p>
          {['WAITING', 'CALLED', 'IN_CONSULTATION'].includes(t.status) && (
            <button
              disabled={write.isPending}
              onClick={() =>
                write.mutate(
                  { path: `/tokens/${id}/qr/regenerate` },
                  { onSuccess: (r) => setQr((r as Token).qrImage) },
                )
              }
            >
              {tr('Replace QR code')}
            </button>
          )}
          {t.status === 'WAITING' && (
            <form
              onSubmit={(e) =>
                write.mutate({
                  path: `/tokens/${id}/status`,
                  method: 'PATCH',
                  data: { action: 'CANCELLED', ...values(e) },
                })
              }
            >
              <Field name="reason" label="Cancellation reason" />
              <button disabled={write.isPending}>{tr('Cancel token')}</button>
            </form>
          )}
          <Info error={write.error} />
        </Ticket>
      )}
    </>
  );
}
