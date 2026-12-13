import { createRoot } from 'react-dom/client';
import {
  BrowserRouter,
  Link,
  Navigate,
  NavLink,
  Route,
  Routes,
  useNavigate,
  useParams,
} from 'react-router-dom';
import {
  QueryClient,
  QueryClientProvider,
  useQueryClient,
} from '@tanstack/react-query';
import { Access } from './pages/public/Access';
import { Landing } from './pages/public/Landing';
import { Patient, Card } from './pages/patient/Patient';
import { Management } from './pages/admin/Management';
import { Audit } from './pages/auditor/Audit';
import { QueueDesk } from './pages/reception/QueueDesk';
import { Verify } from './pages/reception/Verify';
import { Info } from './components/common';
import { DeskTitle, Icon, type IconName } from './components/Visual';
import { api, useRead, type User } from './api/client';
import './style.css';
function ScanLink() {
  const { ref } = useParams();
  return <Verify initial={ref} />;
}
function Site() {
  const me = useRead<{ user: User }>('/auth/me'),
    u = me.data?.user,
    go = useNavigate(),
    qc = useQueryClient();
  const destinations: {id:string;label:string;icon:IconName}[] = u?.role==='PATIENT' ? [{id:'visit',label:'Plan a visit',icon:'ticket'},{id:'history',label:'Token history',icon:'queue'}] : [
    ...(u?.role!=='AUDITOR'?[{id:'operations',label:'Department queue',icon:'queue' as const}]:[]),
    ...(['ADMIN','QUEUE_MANAGER'].includes(u?.role??'')?[{id:'configuration',label:'Configuration',icon:'sliders' as const}]:[]),
    ...(['ADMIN','AUDITOR'].includes(u?.role??'')?[{id:'audit',label:'Audit events',icon:'shield' as const},{id:'anchors',label:'Blockchain anchors',icon:'links' as const}]:[]),
  ];
  const desk = u ? (
    <div className="workbench"><aside className="desk-rail"><p className="eyebrow">Workspace</p><strong>{u.role.toLowerCase().replace('_',' ')}</strong><nav aria-label="Workspace sections">{destinations.map(d=><a key={d.id} href={`#${d.id}`}><Icon name={d.icon}/>{d.label}</a>)}</nav></aside><div className="work-content">
      {u.role === 'PATIENT' ? (
        <Patient />
      ) : u.role === 'AUDITOR' ? (
        <DeskTitle label="Audit workspace" title="Auditor desk" detail="Trace each queue event from its recorded transition to its on-chain commitment." icon="shield"/>
      ) : (
        <QueueDesk user={u} />
      )}{' '}
      {['ADMIN', 'QUEUE_MANAGER'].includes(u.role) && <Management user={u} />}{' '}
      {['ADMIN', 'AUDITOR'].includes(u.role) && (
        <Audit admin={u.role === 'ADMIN'} />
      )}
    </div></div>
  ) : (
    <Navigate to="/login" />
  );
  return (
    <>
      <header>
        <Link className="brand" to="/">
          <span className="brand-glyph"><Icon name="links"/></span><strong>MediChain</strong><span className="brand-op">OP</span>
        </Link>
        <nav>
          {u ? (
            <>
              <NavLink to="/desk"><Icon name="desk"/>My desk</NavLink>
              <NavLink to="/profile"><Icon name="user"/>Profile &amp; help</NavLink>
              <button
                onClick={async () => {
                  await api('/auth/logout', 'POST');
                  qc.clear();
                  go('/');
                }}
              >
                Sign out
              </button>
            </>
          ) : (
            <Link className="nav-pill" to="/login">Sign in</Link>
          )}
        </nav>
      </header>
      <main>
        {me.isPending ? (
          <Info pending />
        ) : (
          <Routes>
            <Route path="/" element={<Landing signedIn={!!u} />} />
            <Route path="/login" element={<Access key="login" />} />
            <Route path="/register" element={<Access key="register" register />} />
            <Route path="/desk" element={desk} />
            <Route
              path="/tokens/:id"
              element={
                u?.role === 'PATIENT' ? <Card /> : <Navigate to="/desk" />
              }
            />
            <Route
              path="/v/:ref"
              element={
                u &&
                ['RECEPTIONIST', 'DOCTOR', 'QUEUE_MANAGER', 'ADMIN'].includes(
                  u.role,
                ) ? (
                  <ScanLink />
                ) : (
                  <Navigate to="/login" />
                )
              }
            />
            <Route
              path="/profile"
              element={
                u ? (
                  <>
                    <DeskTitle label="Account" title="Profile & help" detail="Your account and outpatient support information." icon="user"/>
                    <section><h2>Your profile</h2><p>
                      {u.displayName} · {u.role}
                    </p>
                    </section><section><h2>Visit support</h2><p>
                      For token corrections or help with a visit, contact the
                      hospital reception desk.
                    </p><Link to="/desk" className="button">Return to my desk</Link></section>
                  </>
                ) : (
                  <Navigate to="/login" />
                )
              }
            />
            <Route
              path="*"
              element={
                <p>
                  Page not found. <Link to="/">Return home</Link>
                </p>
              }
            />
          </Routes>
        )}
      </main>
      <footer className="site-footer"><strong>MediChain OP</strong><span>Privacy-conscious outpatient care</span><a href="#root">Back to top ↑</a></footer>
    </>
  );
}
createRoot(document.getElementById('root')!).render(
  <QueryClientProvider client={new QueryClient()}>
    <BrowserRouter>
      <Site />
    </BrowserRouter>
  </QueryClientProvider>,
);
