import { Rail } from './components/Workspace';
import { Language, tr } from './i18n';
import { Display, Receipt, CheckIn } from './pages/public/Shared';
import { Inbox } from './pages/patient/Extras';
import { lazy, Suspense } from 'react';
import { useEffect } from 'react';
if ('serviceWorker' in navigator)
  void navigator.serviceWorker.register('/sw.js');
import { createRoot } from 'react-dom/client';
import {
  BrowserRouter,
  Link,
  Navigate,
  NavLink,
  Route,
  Routes,
  useLocation,
  useParams,
} from 'react-router-dom';
import {
  QueryClient,
  QueryClientProvider,
  useQueryClient,
} from '@tanstack/react-query';
const access = () => import('./pages/public/Access.js');
const Access = lazy(async () => ({ default: (await access()).Access }));
const Factor = lazy(async () => ({ default: (await access()).Factor }));
import { Landing } from './pages/public/Landing';
import { Patient, Card } from './pages/patient/Patient';
const Management = lazy(async () => ({
  default: (await import('./pages/admin/Management.js')).Management,
}));
const Audit = lazy(async () => ({
  default: (await import('./pages/auditor/Audit.js')).Audit,
}));
const QueueDesk = lazy(async () => ({
  default: (await import('./pages/reception/QueueDesk.js')).QueueDesk,
}));
const Verify = lazy(async () => ({
  default: (await import('./pages/reception/Verify.js')).Verify,
}));
import { Info } from './components/common';
import { WalletSettings, VerifyVisit } from './components/Wallet';
import { DeskTitle, Icon, type IconName } from './components/Visual';
import { api, useRead, type User } from './api/client';
import './style.css';
import './components/ui/tokens.css';
import './pages/public/landing.css';
import './permissions.css';
import './intake.css';
import { advanced, toggleMode } from './pages/simple/mode';
import './pages/simple/simple.css';
const Checkin = lazy(async () => ({
  default: (await import('./pages/simple/Checkin.js')).Checkin,
}));
const Care = lazy(async () => ({
  default: (await import('./pages/simple/Care.js')).Care,
}));
const Intake = lazy(async () => ({
  default: (await import('./pages/patient/Intake.js')).Intake,
}));
const Alerts = lazy(async () => ({
  default: (await import('./pages/nurse/Alerts.js')).Alerts,
}));
const Permissions = lazy(async () => ({
  default: (await import('./pages/patient/Permissions.js')).Permissions,
}));
const Documents = lazy(async () => ({
  default: (await import('./pages/patient/Documents.js')).Documents,
}));
const Exchange = lazy(async () => ({
  default: (await import('./pages/patient/Exchange.js')).Exchange,
}));
const Nurse = lazy(async () => ({
  default: (await import('./pages/nurse/Nurse.js')).Nurse,
}));
import { Theme, Gallery } from './components/ui';
declare const __DESIGN__: boolean;
function ScanLink() {
  const { ref } = useParams();
  return <Verify initial={ref} />;
}
function Site() {
  const me = useRead<{ user: User }>('/auth/me'),
    u = me.data?.user,
    qc = useQueryClient();
  const { hash, pathname } = useLocation();
  useEffect(() => {
    if (
      [
        '#visit',
        '#history',
        '#visit-guide',
        '#privacy',
        '#visit-questions',
      ].includes(hash)
    )
      document.getElementById(hash.slice(1))?.scrollIntoView();
    else if (!hash) window.scrollTo(0, 0);
  }, [hash, pathname, u]);
  const destinations: { id: string; label: string; icon: IconName }[] =
    u?.role === 'PATIENT'
      ? [
          { id: 'visit', label: 'Plan a visit', icon: 'ticket' },
          { id: 'history', label: 'Token history', icon: 'queue' },
        ]
      : [
          ...(u?.role !== 'AUDITOR'
            ? [
                {
                  id: 'operations',
                  label: 'Department queue',
                  icon: 'queue' as const,
                },
              ]
            : []),
          ...(['ADMIN', 'QUEUE_MANAGER'].includes(u?.role ?? '')
            ? [
                {
                  id: 'configuration',
                  label: 'Configuration',
                  icon: 'sliders' as const,
                },
              ]
            : []),
          ...(advanced && ['ADMIN', 'AUDITOR'].includes(u?.role ?? '')
            ? [
                { id: 'audit', label: 'Audit events', icon: 'shield' as const },
                {
                  id: 'anchors',
                  label: 'Blockchain anchors',
                  icon: 'links' as const,
                },
              ]
            : []),
        ];
  const desk = u ? (
    <div className="workbench">
      <Rail links={destinations} role={u.role} />
      <div className="work-content">
        {(u.role === 'DOCTOR' || u.role === 'NURSE') && <Alerts key={u.id} />}
        {u.role === 'PATIENT' ? (
          <Patient account={u.id} />
        ) : u.role === 'NURSE' ? (
          <Nurse />
        ) : u.role === 'AUDITOR' ? (
          <DeskTitle
            label="Audit workspace"
            title="Auditor desk"
            detail={
              advanced
                ? 'Trace each queue event from its recorded transition to its on-chain commitment.'
                : 'Choose Advanced to inspect queue events and verification reports.'
            }
            icon="shield"
          />
        ) : (
          <QueueDesk user={u} />
        )}{' '}
        {['ADMIN', 'QUEUE_MANAGER'].includes(u.role) && <Management user={u} />}{' '}
        {advanced && ['ADMIN', 'AUDITOR'].includes(u.role) && (
          <Audit admin={u.role === 'ADMIN'} />
        )}
      </div>
    </div>
  ) : (
    <Navigate to="/login" />
  );
  if (me.isPending)
    return (
      <main>
        <Info pending />
      </main>
    );
  if (
    !advanced &&
    u &&
    ['DOCTOR', 'NURSE'].includes(u.role) &&
    pathname === '/desk'
  )
    return (
      <Suspense fallback={<Info pending />}>
        <Care nurse={u.role === 'NURSE'} />
      </Suspense>
    );
  if (!advanced && pathname === '/' && !u)
    return (
      <Suspense fallback={<Info pending />}>
        <Checkin />
      </Suspense>
    );
  if (!advanced && pathname === '/' && u)
    return <Navigate to="/desk" replace />;
  if (!advanced && /^\/(documents|exchange|verify-visit)\//.test(pathname))
    return <Navigate to="/desk" replace />;
  return (
    <>
      <a className="skip" href="#content">
        {tr('Skip to content')}
      </a>
      <header>
        <Link className="brand" to="/">
          <span className="brand-glyph">
            <svg viewBox="0 0 36 36" aria-hidden="true">
              <path
                fill="currentColor"
                d="M12 2h12v10h10v12H24v10H12V24H2V12h10Z"
              />
              <path
                d="M4 18h9l3-6 4 12 3-6h9"
                fill="none"
                stroke="var(--accent)"
                strokeWidth="2.4"
                strokeLinejoin="round"
              />
            </svg>
          </span>
          <strong>MediChain</strong>
          <span className="brand-op">OP</span>
          <span className="demo-label">Demo data</span>
        </Link>
        {pathname === '/' && (
          <nav className="jump" aria-label="Explore">
            <a href="#visit-guide">{tr('How it works')}</a>
            <a href="#privacy">{tr('Privacy')}</a>
            <a href="#visit-questions">{tr('FAQs')}</a>
          </nav>
        )}
        <nav aria-label="Account">
          <Language />
          {advanced && <Theme />}
          <button onClick={toggleMode}>
            {advanced ? 'Simple mode' : 'Advanced'}
          </button>
          {u ? (
            <>
              <NavLink to="/desk">
                <Icon name="desk" />
                {tr('My desk')}
              </NavLink>
              <NavLink to="/profile">
                <Icon name="user" />
                {tr('Profile & help')}
              </NavLink>
              <button
                onClick={async () => {
                  await api('/auth/logout', 'POST');
                  sessionStorage.removeItem('advanced');
                  qc.clear();
                  sessionStorage.removeItem('pass');
                  sessionStorage.removeItem('visitDraft');
                  localStorage.removeItem('browserAlerts');
                  location.replace('/');
                }}
              >
                {tr('Sign out')}
              </button>
            </>
          ) : (
            <Link
              className="nav-pill"
              to={pathname === '/login' ? '/register' : '/login'}
            >
              {tr(pathname === '/login' ? 'Create account' : 'Sign in')}
            </Link>
          )}
        </nav>
      </header>
      <main id="content" tabIndex={-1}>
        {u?.role === 'PATIENT' && <Inbox />}
        <Suspense fallback={<Info pending />}>
          <Routes>
            <Route path="/receipt/:id" element={<Receipt />} />
            <Route
              path="/check-in/:id"
              element={<CheckIn patient={u?.role === 'PATIENT'} />}
            />
            <Route path="/" element={<Landing signedIn={!!u} />} />
            {__DESIGN__ && <Route path="/design" element={<Gallery />} />}
            <Route path="/login" element={<Access key="login" />} />
            <Route
              path="/register"
              element={<Access key="register" register />}
            />
            <Route path="/desk" element={desk} />
            <Route
              path="/exchange/:id"
              element={
                u?.role === 'PATIENT' ? (
                  <Exchange key={pathname} />
                ) : (
                  <Navigate to="/desk" replace />
                )
              }
            />
            <Route
              path="/verify-visit/:id"
              element={
                u?.role === 'PATIENT' ? (
                  <VerifyVisit />
                ) : (
                  <Navigate to="/desk" />
                )
              }
            />
            <Route
              path="/intake/:id"
              element={
                u?.role === 'PATIENT' ? (
                  <Intake key={u.id} />
                ) : (
                  <Navigate to="/desk" replace />
                )
              }
            />
            <Route
              path="/permissions"
              element={
                u?.role === 'PATIENT' ? (
                  <Permissions />
                ) : (
                  <Navigate to="/desk" replace />
                )
              }
            />
            <Route
              path="/documents/:id"
              element={
                u?.role === 'PATIENT' ? (
                  <Documents />
                ) : (
                  <Navigate to="/desk" replace />
                )
              }
            />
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
                    <DeskTitle
                      label="Account"
                      title="Profile & help"
                      detail="Your account and outpatient support information."
                      icon="user"
                    />
                    <section>
                      <h2>Your profile</h2>
                      <p>
                        {u.displayName} · {u.role}
                      </p>
                      {u.role === 'PATIENT' && (
                        <Link className="secondary" to="/permissions">
                          {tr('Manage permissions')}
                        </Link>
                      )}
                    </section>
                    {advanced &&
                      (u.role === 'DOCTOR' || u.role === 'PATIENT') && (
                        <WalletSettings doctor={u.role === 'DOCTOR'} />
                      )}
                    {['ADMIN', 'AUDITOR'].includes(u.role) && (
                      <Factor active={u.totpActive} />
                    )}
                    <section>
                      <h2>Visit support</h2>
                      <p>
                        For token corrections or help with a visit, contact the
                        hospital reception desk.
                      </p>
                      <Link to="/desk" className="button">
                        Return to my desk
                      </Link>
                    </section>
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
        </Suspense>
      </main>
      {u?.role === 'PATIENT' && (
        <nav className="bottom-nav" aria-label="Patient">
          <Link to="/desk#visit">{tr('Visit')}</Link>
          <Link to="/desk#history">{tr('History')}</Link>
          <Link to="/profile">{tr('Profile')}</Link>
        </nav>
      )}
      <footer className="site-footer">
        <strong>MediChain OP</strong>
        <span>Privacy-conscious outpatient care</span>
        <a href="#root">Back to top ↑</a>
      </footer>
    </>
  );
}
createRoot(document.getElementById('root')!).render(
  <QueryClientProvider client={new QueryClient()}>
    <BrowserRouter>
      <Routes>
        <Route
          path="/kiosk"
          element={
            <Suspense fallback={<Info pending />}>
              <Checkin kiosk />
            </Suspense>
          }
        />
        <Route
          path="/kiosk/:id"
          element={
            <Suspense fallback={<Info pending />}>
              <Checkin kiosk />
            </Suspense>
          }
        />
        {!advanced && (
          <Route
            path="/check-in/:id"
            element={
              <Suspense fallback={<Info pending />}>
                <Checkin />
              </Suspense>
            }
          />
        )}
        <Route path="/display/:id" element={<Display />} />
        <Route path="*" element={<Site />} />
      </Routes>
    </BrowserRouter>
  </QueryClientProvider>,
);
