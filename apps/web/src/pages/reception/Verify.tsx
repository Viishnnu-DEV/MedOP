import { useEffect, useRef, useState } from 'react';
import type { Html5Qrcode } from 'html5-qrcode';
import { useWrite } from '../../api/client';
import { Info, qrNote } from '../../components/common';
export function Verify({ initial = '' }: { initial?: string }) {
  const [raw, setRaw] = useState(initial),
    [message, setMessage] = useState(''),
    scanner = useRef<Html5Qrcode>(),
    write = useWrite();
  useEffect(
    () => () => {
      if (scanner.current?.isScanning)
        void scanner.current.stop().catch(() => {});
    },
    [],
  );
  const result = write.data as
    | {
        tokenNumber: string;
        department: string;
        serviceDate: string;
        status: string;
      }
    | undefined;
  return (
    <section>
      <h2>Verify QR</h2>
      <p>{qrNote}</p>
      <div id="camera" />
      <button
        onClick={async () => {
          try {
            const { Html5Qrcode } = await import('html5-qrcode');
            const reader = scanner.current ?? new Html5Qrcode('camera');
            scanner.current = reader;
            if (reader.isScanning) return;
            await reader.start(
              { facingMode: 'environment' },
              { fps: 8 },
              (text) => {
                setRaw(text);
                void reader.stop();
              },
              () => {},
            );
          } catch {
            setMessage('Camera unavailable. Paste the reference below.');
          }
        }}
      >
        Scan with camera
      </button>
      <p role="status">{message}</p>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          write.mutate({
            path: '/tokens/verify',
            data: { reference: raw.trim().split('/').at(-1) },
          });
        }}
      >
        <label>
          QR reference or URL
          <input
            value={raw}
            onChange={(e) => setRaw(e.target.value)}
            required
          />
        </label>
        <button disabled={write.isPending}>Verify token</button>
      </form>
      <Info error={write.error} />
      {result && (
        <p role="status">
          {result.tokenNumber} · {result.department} · {result.serviceDate} ·{' '}
          {result.status}
        </p>
      )}
    </section>
  );
}
