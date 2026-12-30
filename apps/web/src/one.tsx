import { createRoot } from 'react-dom/client';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Suspense, lazy } from 'react';
declare const __REGRESSION__: boolean;
if (__REGRESSION__ && !window.name.startsWith('one-test')) {
  void import('./main.js');
} else {
  const doctor = location.pathname === '/doctor';
  if (!doctor && location.pathname !== '/kiosk')
    history.replaceState(null, '', '/kiosk');
  const Screen = doctor
    ? lazy(async () => ({
        default: (await import('./pages/one/Doctor.js')).Doctor,
      }))
    : lazy(async () => ({
        default: (await import('./pages/one/Kiosk.js')).Kiosk,
      }));
  createRoot(document.getElementById('root')!).render(
    <QueryClientProvider client={new QueryClient()}>
      <Suspense fallback={<p role="status">MediChain OP…</p>}>
        <Screen />
      </Suspense>
    </QueryClientProvider>,
  );
}
