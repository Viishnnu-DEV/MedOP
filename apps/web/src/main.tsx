import {Rail} from './components/Workspace';
import {Language,tr} from './i18n';
import {Display,Receipt,CheckIn} from './pages/public/Shared';
import {Inbox} from './pages/patient/Extras';
import {Factor} from './pages/public/Access';
if('serviceWorker' in navigator)void navigator.serviceWorker.register('/sw.js');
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
import './components/ui/tokens.css';
import {Theme,Gallery} from './components/ui';
declare const __DESIGN__:boolean;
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
    <div className="workbench"><Rail links={destinations} role={u.role}/><div className="work-content">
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
        <nav><Language/><Theme/>
          {u ? (
            <>
              <NavLink to="/desk"><Icon name="desk"/>{tr('My desk')}</NavLink>
              <NavLink to="/profile"><Icon name="user"/>{tr('Profile & help')}</NavLink>
              <button
                onClick={async () => {
                  await api('/auth/logout', 'POST');
                  qc.clear();sessionStorage.removeItem('pass');localStorage.removeItem('browserAlerts');
                  go('/');
                }}
              >
                {tr('Sign out')}
              </button>
            </>
          ) : (
            <Link className="nav-pill" to="/login">{tr('Sign in')}</Link>
          )}
        </nav>
      </header>
      <main>{u?.role==='PATIENT'&&<Inbox/>}
        {me.isPending ? (
          <Info pending />
        ) : (
          <Routes><Route path="/receipt/:id" element={<Receipt/>}/><Route path="/check-in/:id" element={<CheckIn patient={u?.role==='PATIENT'}/>}/>
            <Route path="/" element={<Landing signedIn={!!u} />} />
            {__DESIGN__&&<Route path="/design" element={<Gallery/>}/>}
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
                    </section>{['ADMIN','AUDITOR'].includes(u.role)&&<Factor active={u.totpActive}/>}<section><h2>Visit support</h2><p>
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
      {u?.role==='PATIENT'&&<nav className="bottom-nav" aria-label="Patient"><Link to="/desk#visit">{tr('Visit')}</Link><Link to="/desk#history">{tr('History')}</Link><Link to="/profile">{tr('Profile')}</Link></nav>}<footer className="site-footer"><strong>MediChain OP</strong><span>Privacy-conscious outpatient care</span><a href="#root">Back to top ↑</a></footer>
    </>
  );
}
createRoot(document.getElementById('root')!).render(
  <QueryClientProvider client={new QueryClient()}>
    <BrowserRouter>
      <Routes><Route path="/display/:id" element={<Display/>}/><Route path="*" element={<Site/>}/></Routes>
    </BrowserRouter>
  </QueryClientProvider>,
);
