import { Toast, EmptyState } from '../../components/ui';
import { advanced } from '../simple/mode';
import { useEffect, useRef, useState } from 'react';
import { comments } from '@medichain/shared';
import { Link } from 'react-router-dom';
import { useRead, useWrite, type Token } from '../../api/client';
import { Field, Info, values } from '../../components/common';
import { tr } from '../../i18n';
export function Profiles({
  select,
  id,
}: {
  select: (s: string) => void;
  id: string;
}) {
  const q = useRead<{ id: string; alias: string }[]>('/me/dependents'),
    write = useWrite();
  return (
    <>
      <label>
        {tr('Visit for')}
        <select value={id} onChange={(e) => select(e.target.value)}>
          <option value="">{tr('Myself')}</option>
          {q.data?.map((d) => (
            <option value={d.id} key={d.id}>
              {d.alias}
            </option>
          ))}
        </select>
      </label>
      <details>
        <summary>{tr('Add dependent')}</summary>
        <form
          onSubmit={(e) => {
            const el = e.currentTarget;
            write.mutate(
              { path: '/me/dependents', data: values(e) },
              {
                onSuccess: (r) => {
                  select((r as { id: string }).id);
                  el.reset();
                  el.closest('details')?.removeAttribute('open');
                },
              },
            );
          }}
        >
          <Field name="alias" label="Nickname only" maxLength={30} />
          <button disabled={write.isPending}>{tr('Save profile')}</button>
        </form>
      </details>
      <Info error={write.error ?? q.error} />
    </>
  );
}
type Message = { id: string; kind: string; createdAt: string };
export function Inbox() {
  const feed = useRead<Message[]>('/me/notifications', true, true),
    seen = useRef<string>();
  const [enabled, setEnabled] = useState(
    localStorage.getItem('browserAlerts') === 'yes',
  );
  useEffect(() => {
    if (!feed.data) return;
    const latest = feed.data[0];
    if (
      enabled &&
      seen.current !== undefined &&
      'Notification' in window &&
      Notification.permission === 'granted'
    ) {
      for (const item of feed.data) {
        if (item.id === seen.current) break;
        try {
          new Notification(tr(item.kind));
        } catch {
          void navigator.serviceWorker
            ?.getRegistration()
            .then((r) => r?.showNotification(tr(item.kind)));
        }
      }
    }
    seen.current = latest?.id ?? '';
  }, [feed.data, enabled]);
  return (
    <details className="inbox">
      <summary>
        {tr('Notifications')} · {feed.data?.length ?? 0}
      </summary>
      {'Notification' in window && (
        <button
          onClick={async () => {
            const next =
              !enabled &&
              (await Notification.requestPermission()) === 'granted';
            setEnabled(next);
            localStorage.setItem('browserAlerts', next ? 'yes' : 'no');
          }}
        >
          {enabled ? 'Disable' : 'Enable'} browser alerts
        </button>
      )}
      <Info error={feed.error} pending={feed.isPending} />
      {feed.data?.length === 0 && <p>{tr('No notifications yet.')}</p>}
      <ol aria-live="polite">
        {feed.data?.map((n) => (
          <li key={n.id}>
            {tr(n.kind)} · {new Date(n.createdAt).toLocaleString()}
          </li>
        ))}
      </ol>
    </details>
  );
}
export function Aftercare({ t }: { t: Token }) {
  const write = useWrite();
  return (
    <>
      <div aria-live="polite">
        {t.paused && <p>Calls paused</p>}
        {t.bulletin && <p>{t.bulletin}</p>}
        {t.hold && (
          <p>
            Running late · {t.hold}{' '}
            {t.holdUntil &&
              `until ${new Date(t.holdUntil).toLocaleTimeString()}`}
          </p>
        )}
      </div>
      {!t.hold &&
        (t.status === 'CALLED' ||
          (t.status === 'WAITING' && (t.ahead ?? 99) <= 1)) && (
          <>
            <button
              disabled={write.isPending}
              onClick={() =>
                write.mutate({
                  path: `/tokens/${t.id}/operations`,
                  data: { action: 'request' },
                })
              }
            >
              {tr('Running late')}
            </button>
            <p>Request one 10-minute hold. Staff approval required.</p>
          </>
        )}
      {t.receipt && (
        <>
          {advanced && (
            <Link to={`/receipt/${t.receipt}`}>{tr('Visit receipt')}</Link>
          )}
          {t.rated ? (
            <Toast>
              <EmptyState kind="success">Feedback received.</EmptyState>
            </Toast>
          ) : (
            <form
              onSubmit={(e) => {
                const v = values(e);
                write.mutate({
                  path: `/tokens/${t.id}/feedback`,
                  data: {
                    rating: Number(v.rating),
                    comment: v.comment || undefined,
                  },
                });
              }}
            >
              <label>
                Queue rating
                <select required name="rating">
                  <option value="">Rate your experience</option>
                  {[1, 2, 3, 4, 5].map((n) => (
                    <option key={n}>{n}</option>
                  ))}
                </select>
              </label>
              <label>
                Queue comment
                <select name="comment">
                  <option value="">Optional</option>
                  {comments.map((c) => (
                    <option key={c}>{c}</option>
                  ))}
                </select>
              </label>
              <button disabled={write.isPending}>{tr('Save feedback')}</button>
            </form>
          )}
        </>
      )}
      <Info error={write.error} />
    </>
  );
}
