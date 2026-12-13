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
const historyViews=['All visits','Active','Past'] as const;
const activeStatus=(s:string)=>['WAITING','CALLED','IN_CONSULTATION'].includes(s);
export function Patient() {
  const [hospital, setHospital] = useState(''),
    [dept, setDept] = useState('');
  const hospitals = useRead<Hospital[]>('/hospitals'),
    departments = useRead<Dept[]>(
      `/hospitals/${hospital}/departments`,
      !!hospital,
    ),
    history = useRead<Token[]>('/me/tokens', true, true);
  const write = useWrite(),
    go = useNavigate();
  const [view,setView]=useState<typeof historyViews[number]>('All visits');
  const visits=history.data?.filter(t=>view==='All visits'||(view==='Active')===activeStatus(t.status));
  return (
    <>
      <DeskTitle label="Patient desk" title="Plan your visit" detail="Choose where you’re going, then keep your token close." icon="ticket"/>
      <div className="patient-grid">
      <section id="visit"><p className="section-kicker">Check-in</p>
        <h2>Request a token</h2>
        <label>
          Hospital
          <select
            value={hospital}
            onChange={(e) => {
              setHospital(e.target.value);
              setDept('');
            }}
          >
            <option value="">Select a hospital</option>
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
              Department
              <select value={dept} onChange={(e) => setDept(e.target.value)}>
                <option value="">Select a department</option>
                {departments.data?.map((d) => (
                  <option
                    disabled={!d.tokenIssuanceOpen}
                    key={d.id}
                    value={d.id}
                  >
                    {d.name} · {d.tokenIssuanceOpen ? 'Open' : 'Closed'}
                  </option>
                ))}
              </select>
            </label>
            <Info pending={departments.isPending} error={departments.error} />
          </>
        )}
        <p>
          This token is subject to hospital rules and does not guarantee a
          consultation at an exact time.
        </p>
        <button
          disabled={!dept || write.isPending}
          onClick={() =>
            write.mutate(
              {
                path: '/tokens',
                data: { hospitalId: hospital, departmentId: dept },
              },
              {
                onSuccess: (data) => {
                  const t = data as Token;
                  go(`/tokens/${t.id}`, { state: { qrImage: t.qrImage } });
                },
              },
            )
          }
        >
          Request token
        </button>
        <Info error={write.error} />
      </section>
      <section id="history"><p className="section-kicker">Visit library</p>
        <h2>Your tokens</h2>
        <Segments label="Filter token history" items={historyViews} value={view} onChange={setView}/>
        <Info pending={history.isPending} error={history.error} />
        {visits?.length === 0 && <p className="empty-panel"><Icon name="ticket"/>{view==='All visits'?'No visits yet.':`No ${view.toLowerCase()} visits.`}</p>}
        <ul className="visit-list">
          {visits?.map((t) => (
            <li key={t.id}>
              <Link to={`/tokens/${t.id}`}>{t.tokenNumber}<Icon name="arrow"/></Link><small>{t.serviceDate}</small><span className="badge" data-status={t.status}>{t.status}</span>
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
    loc = useLocation(),
    [qr, setQr] = useState<string | undefined>(loc.state?.qrImage);
  const query = useRead<Token>(`/tokens/${id}`, true, true),
    write = useWrite(),
    t = query.data;
  useLive(id);
  return (
    <>
      <Link to="/desk">Back to desk</Link>
      <DeskTitle label="Visit pass" title="Digital token" detail="Your token, queue position and QR code in one place." icon="ticket"/>
      <Info pending={query.isPending} error={query.error} />
      {t && (
        <section className="digital-pass"><p className="section-kicker">Outpatient token · {t.serviceDate}</p>
          <p className="number">{t.tokenNumber}</p>
          <div aria-live="polite">
            <p className="badge" data-status={t.status}>{t.status}</p>
            {['WAITING','CALLED','IN_CONSULTATION','COMPLETED'].includes(t.status)&&<ol className="visit-track" aria-label="Visit progress">{['WAITING','CALLED','IN_CONSULTATION','COMPLETED'].map((s,i)=><li key={s} aria-current={s===t.status?'step':undefined} data-done={i<=['WAITING','CALLED','IN_CONSULTATION','COMPLETED'].indexOf(t.status)}>{['Waiting','Called','Consultation','Complete'][i]}</li>)}</ol>}
            <p>Ahead of you: {t.ahead}</p>
            <p>
              {t.range
                ? `Estimated wait: ${t.range.min}–${t.range.max} minutes (${t.confidence} confidence)`
                : 'No wait estimate available.'}
            </p>
          </div>
          <p>Approximate — actual time may vary.</p>
          <p>
            Last updated: {new Date(query.dataUpdatedAt).toLocaleTimeString()}
          </p>
          {qr && (
            <img
              src={qr}
              width="192"
              height="192"
              alt="Scannable reference for this token"
            />
          )}
          <p>{qrNote}</p>
          <p>
            This token is subject to hospital rules and does not guarantee a
            consultation at an exact time.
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
              Replace QR code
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
              <button disabled={write.isPending}>Cancel token</button>
            </form>
          )}
          <Info error={write.error} />
        </section>
      )}
    </>
  );
}
