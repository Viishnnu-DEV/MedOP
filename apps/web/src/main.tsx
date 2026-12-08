import { createRoot } from 'react-dom/client';
import {
  BrowserRouter,
  Link,
  Navigate,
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
import { Landing, Access } from './pages/public/Access';
import { Patient, Card } from './pages/patient/Patient';
import { Management } from './pages/admin/Management';
import { Audit } from './pages/auditor/Audit';
import { QueueDesk } from './pages/reception/QueueDesk';
import { Verify } from './pages/reception/Verify';
import { Info } from './components/common';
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
  const desk = u ? (
    <>
      {u.role === 'PATIENT' ? (
        <Patient />
      ) : u.role === 'AUDITOR' ? (
        <h1>Auditor desk</h1>
      ) : (
        <QueueDesk user={u} />
      )}{' '}
      {['ADMIN', 'QUEUE_MANAGER'].includes(u.role) && <Management user={u} />}{' '}
      {['ADMIN', 'AUDITOR'].includes(u.role) && (
        <Audit admin={u.role === 'ADMIN'} />
      )}
    </>
  ) : (
    <Navigate to="/login" />
  );
  return (
    <>
      <header>
        <Link to="/">
          <strong>MediChain OP</strong>
        </Link>
        <nav>
          {u ? (
            <>
              <Link to="/desk">My desk</Link>
              <Link to="/profile">Profile &amp; help</Link>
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
            <Link to="/login">Sign in</Link>
          )}
        </nav>
      </header>
      <main>
        {me.isPending ? (
          <Info pending />
        ) : (
          <Routes>
            <Route path="/" element={<Landing />} />
            <Route path="/login" element={<Access />} />
            <Route path="/register" element={<Access register />} />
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
                    <h1>Profile &amp; help</h1>
                    <p>
                      {u.displayName} · {u.role}
                    </p>
                    <p>
                      For token corrections or help with a visit, contact the
                      hospital reception desk.
                    </p>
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
