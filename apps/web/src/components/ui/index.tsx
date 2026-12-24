import {
  useEffect,
  useRef,
  useState,
  type ComponentProps,
  type ReactNode,
} from 'react';
import { Segments as Tabs } from '../Visual';
export { Tabs };
export function Button(props: ComponentProps<'button'>) {
  return <button type="button" {...props} />;
}
export function Card(props: ComponentProps<'section'>) {
  return <section {...props} />;
}
export function Badge(props: ComponentProps<'span'>) {
  return <span className="badge" {...props} />;
}
export function Input(props: ComponentProps<'input'>) {
  return <input {...props} />;
}
export function Table({
  head,
  children,
}: {
  head: string[];
  children: ReactNode;
}) {
  return (
    <div className="table-wrap">
      <table>
        <thead>
          <tr>
            {head.map((h) => (
              <th scope="col" key={h}>
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>{children}</tbody>
      </table>
    </div>
  );
}
export function Modal({
  title,
  close,
  children,
}: {
  title: string;
  close: () => void;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    ref.current?.showModal();
  }, []);
  return (
    <dialog ref={ref} aria-label={title} onCancel={close}>
      <h2>{title}</h2>
      {children}
      <Button onClick={close}>Close</Button>
    </dialog>
  );
}
export function Toast({ children }: { children: ReactNode }) {
  return (
    <div role="status" className="toast">
      {children}
    </div>
  );
}
export function Skeleton() {
  return (
    <div role="status" className="skeleton">
      Loading…
    </div>
  );
}
const art = {
  queue: 'M9 15h14m6 0h23M9 24h14m6 0h18M9 33h14m6 0h11',
  token: 'M6 10h50v8a6 6 0 0 0 0 12v8H6v-8a6 6 0 0 0 0-12ZM40 11v6m0 5v5m0 5v5',
  offline:
    'M14 35C1 33 3 15 17 16C20 0 46 0 46 18C63 17 63 35 49 35H14M7 3L54 45',
  error: 'M32 5L5 42h54ZM32 19v9m0 6v1',
  success: 'M12 24l14 14L53 9',
};
export function EmptyState({
  kind,
  children,
}: {
  kind: keyof typeof art;
  children: ReactNode;
}) {
  return (
    <div className="empty-panel">
      <svg
        aria-hidden="true"
        width="64"
        height="48"
        viewBox="0 0 64 48"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d={art[kind]} />
      </svg>
      {children}
    </div>
  );
}
export function Stepper({ steps, index }: { steps: string[]; index: number }) {
  return (
    <ol className="visit-track" aria-label="Visit progress">
      {steps.map((label, i) => (
        <li
          key={label}
          aria-current={index === i ? 'step' : undefined}
          data-done={i <= index}
        >
          {label}
        </li>
      ))}
    </ol>
  );
}
export function StatusPill({ status }: { status: string }) {
  return (
    <Badge data-status={status}>
      <span aria-hidden="true">
        {/COMPLETED|VERIFIED|CONFIRMED|ANCHORED/.test(status)
          ? '✓'
          : /CANCEL|NO_SHOW|FAIL|MISMATCH/.test(status)
            ? '!'
            : status === 'CALLED'
              ? '↗'
              : '◷'}
      </span>{' '}
      <span>
        {status === 'MISMATCH' ? 'Flagged for investigation' : status}
      </span>
    </Badge>
  );
}
const media = matchMedia('(prefers-color-scheme: dark)');
function apply() {
  document.documentElement.dataset.theme =
    localStorage.getItem('theme') ?? (media.matches ? 'dark' : 'light');
}
apply();
media.addEventListener('change', apply);
export function Theme() {
  const [dark, setDark] = useState(
    document.documentElement.dataset.theme === 'dark',
  );
  useEffect(() => {
    const sync = () =>
      setDark(document.documentElement.dataset.theme === 'dark');
    media.addEventListener('change', sync);
    return () => media.removeEventListener('change', sync);
  }, []);
  return (
    <Button
      aria-label={dark ? 'Light theme' : 'Dark theme'}
      onClick={() => {
        localStorage.setItem('theme', dark ? 'light' : 'dark');
        apply();
        setDark(!dark);
      }}
    >
      <svg
        width="21"
        height="21"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        aria-hidden="true"
      >
        {dark ? (
          <>
            <circle cx="12" cy="12" r="4" />
            <path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5" />
          </>
        ) : (
          <path d="M21 14A9 9 0 0 1 10 3a9 9 0 1 0 11 11Z" />
        )}
      </svg>
    </Button>
  );
}
export function Gallery() {
  const [open, set] = useState(false),
    [tab, choose] = useState('Ticket');
  return (
    <Card>
      <h1>Ticket × Ledger</h1>
      <Tabs
        label="Examples"
        items={['Ticket', 'Ledger']}
        value={tab}
        onChange={choose}
      />
      <Badge>{tab}</Badge>
      <StatusPill status="WAITING" />
      <label>
        Token
        <Input />
      </label>
      <Button onClick={() => set(true)}>Open modal</Button>
      {open && (
        <Modal title="Example" close={() => set(false)}>
          Queue
        </Modal>
      )}
      <Toast>Saved</Toast>
      <Skeleton />
      <Stepper
        steps={['Waiting', 'Called', 'Consultation', 'Complete']}
        index={1}
      />
      <Table head={['Token', 'State']}>
        <tr>
          <td>GM-014</td>
          <td>Called</td>
        </tr>
      </Table>
      {(['queue', 'token', 'offline', 'success', 'error'] as const).map(
        (kind) => (
          <EmptyState key={kind} kind={kind}>
            {kind}
          </EmptyState>
        ),
      )}
    </Card>
  );
}
