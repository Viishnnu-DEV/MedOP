import '@fontsource/noto-sans/400.css';
import '@fontsource/noto-sans/600.css';
import '@fontsource/noto-sans/700.css';
import '@fontsource/noto-sans-tamil/400.css';
import '@fontsource/noto-sans-tamil/600.css';
import '@fontsource/noto-sans-tamil/700.css';
import '@fontsource/noto-sans-malayalam/400.css';
import '@fontsource/noto-sans-malayalam/600.css';
import '@fontsource/noto-sans-malayalam/700.css';
import '@fontsource/noto-sans-devanagari/400.css';
import '@fontsource/noto-sans-devanagari/600.css';
import '@fontsource/noto-sans-devanagari/700.css';
import { createRoot } from 'react-dom/client';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Suspense, lazy } from 'react';
declare const __REGRESSION__: boolean;
if (__REGRESSION__ && !window.name.startsWith('one-test')) {
  void import('./main.js');
} else {
  const path = location.pathname;
  const isDoctorLogin = path === '/doctor/login';
  const isDoctor = path === '/doctor' || isDoctorLogin;
  const isKiosk = path === '/kiosk';
  const isHome = path === '/';
  if (!isDoctor && !isKiosk && !isHome) {
    history.replaceState(null, '', '/');
  }
  const Screen = isDoctor
    ? lazy(async () => ({
        default: (await import('./pages/one/Doctor.js')).Doctor,
      }))
    : isKiosk
      ? lazy(async () => ({
          default: (await import('./pages/one/Kiosk.js')).Kiosk,
        }))
      : lazy(async () => ({
          default: (await import('./pages/one/Home.js')).Home,
        }));
  createRoot(document.getElementById('root')!).render(
    <QueryClientProvider client={new QueryClient()}>
      <Suspense fallback={<p role="status">MediChain OP…</p>}>
        <Screen />
      </Suspense>
    </QueryClientProvider>,
  );
}
