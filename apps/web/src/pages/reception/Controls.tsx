import { useEffect, useRef, useState } from 'react';
import { announcements, notes } from '@medichain/shared';
import {
  useRead,
  useWrite,
  type Dept,
  type Token,
  type User,
} from '../../api/client';
import { Info } from '../../components/common';
export function Controls({
  d,
  user,
  rows,
}: {
  d: Dept;
  user: User;
  rows?: Token[];
}) {
  const manager = ['ADMIN', 'QUEUE_MANAGER'].includes(user.role),
    doctor = user.role === 'DOCTOR';
  const [show, setShow] = useState(false),
    audio = useRef<AudioContext>(),
    prev = useRef<number>();
  const base = `/departments/${d.id}`,
    poster = useRead<{ qr: string }>(base + '/poster', show),
    write = useWrite();
  const set = (data: object) =>
    write.mutate({ path: base + '/control', method: 'PATCH', data });
  useEffect(() => {
    if (!doctor) return;
    const key = (e: KeyboardEvent) => {
      if (
        e.repeat ||
        e.ctrlKey ||
        e.metaKey ||
        e.altKey ||
        e.shiftKey ||
        document.querySelector('dialog[open]') ||
        (e.target as HTMLElement).closest(
          'input,select,textarea,[contenteditable]',
        )
      )
        return;
      const k = e.key.toLowerCase();
      if (!['n', 's', 'c'].includes(k)) return;
      const targets = document.querySelectorAll<HTMLButtonElement>(
        `button[data-key="${k}"]`,
      );
      if (targets.length === 1) targets[0]?.click();
    };
    window.addEventListener('keydown', key);
    return () => {
      window.removeEventListener('keydown', key);
      void audio.current?.close();
    };
  }, [doctor]);
  useEffect(() => {
    if (!rows) return;
    const count = rows.filter((t) => t.arrived).length,
      a = audio.current;
    if (a && prev.current !== undefined && count > prev.current) {
      const tone = a.createOscillator(),
        gain = a.createGain();
      gain.gain.value = 0.08;
      tone.connect(gain).connect(a.destination);
      tone.start();
      tone.stop(a.currentTime + 0.2);
    }
    prev.current = count;
  }, [rows]);
  return (
    <section>
      <h2>{d.paused ? 'Calls paused' : 'Queue controls'}</h2>
      <a href={`/display/${d.id}`} target="_blank" rel="noreferrer">
        Open waiting room display
      </a>
      {!doctor && (
        <button onClick={() => setShow(!show)}>Check-in poster</button>
      )}
      {show && (
        <>
          <Info pending={poster.isPending} error={poster.error} />
          {poster.data && (
            <article className="poster">
              <h2>{d.name}</h2>
              <p>Scan to request a token</p>
              <img src={poster.data.qr} alt="Department check-in QR" />
              <button onClick={() => window.print()}>Print poster</button>
            </article>
          )}
        </>
      )}
      {doctor && (
        <>
          <p>
            N · next, S · start, C · complete when a single matching action is
            visible.
          </p>
          <button
            onClick={() => {
              audio.current ??= new AudioContext();
              void audio.current.resume();
            }}
          >
            Enable arrival sound
          </button>
        </>
      )}
      {(manager || doctor) && (
        <>
          <button
            disabled={write.isPending}
            onClick={() => set({ paused: !d.paused })}
          >
            {d.paused ? 'Resume calls' : 'Pause calls'}
          </button>
          <label>
            Announcement
            <select
              value={d.bulletin ?? ''}
              onChange={(e) => set({ bulletin: e.target.value || null })}
            >
              <option value="">None</option>
              {announcements.map((a) => (
                <option key={a}>{a}</option>
              ))}
            </select>
          </label>
        </>
      )}
      {manager && (
        <details>
          <summary>Schedule and assistance</summary>
          <label>
            <input
              type="checkbox"
              checked={d.supportEnabled}
              onChange={(e) => set({ supportEnabled: e.target.checked })}
            />
            Staff assistance flags
          </label>
          <fieldset>
            <legend>Closed days (UTC)</legend>
            {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((day, i) => (
              <label key={day}>
                <input
                  type="checkbox"
                  checked={d.closedDays.includes(i)}
                  onChange={(e) =>
                    set({
                      closedDays: e.target.checked
                        ? [...d.closedDays, i]
                        : d.closedDays.filter((x) => x !== i),
                    })
                  }
                />
                {day}
              </label>
            ))}
          </fieldset>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              set({
                holidays: [
                  ...new Set([
                    ...d.holidays,
                    String(new FormData(e.currentTarget).get('day')),
                  ]),
                ],
              });
            }}
          >
            <label>
              Holiday
              <input required name="day" type="date" />
            </label>
            <button>Add holiday</button>
          </form>
          {d.holidays.map((day) => (
            <button
              key={day}
              onClick={() =>
                set({ holidays: d.holidays.filter((x) => x !== day) })
              }
            >
              Remove {day}
            </button>
          ))}
        </details>
      )}
      {manager && <a href={`/api${base}/report.csv`}>Download daily CSV</a>}
      <Info error={write.error} />
    </section>
  );
}
export function Actions({ t, user, d }: { t: Token; user: User; d: Dept }) {
  const write = useWrite(),
    op = (action: string, extra = {}) =>
      write.mutate({
        path: `/tokens/${t.id}/operations`,
        data: { action, ...extra },
      });
  if (!['WAITING', 'CALLED', 'IN_CONSULTATION'].includes(t.status)) return null;
  return (
    <div>
      {t.arrived && <strong>✓ Arrived </strong>}
      {t.assistance && <strong>Assistance requested </strong>}
      {t.note}
      {t.hold && (
        <p>
          Hold · {t.hold}{' '}
          {t.holdUntil && new Date(t.holdUntil).toLocaleTimeString()}
        </p>
      )}
      {t.hold === 'PENDING' &&
        user.role !== 'ADMIN' &&
        t.status !== 'IN_CONSULTATION' && (
          <>
            <button onClick={() => op('approve')}>Approve 10 min</button>
            <button onClick={() => op('reject')}>Reject hold</button>
          </>
        )}
      {user.role === 'RECEPTIONIST' && (
        <>
          {!t.arrived && (
            <button onClick={() => op('arrival')}>Mark arrived</button>
          )}
          <label>
            Operational note
            <select
              value={t.note ?? ''}
              onChange={(e) => op('note', { note: e.target.value })}
            >
              <option value="" disabled>
                Select phrase
              </option>
              {notes.map((n) => (
                <option key={n}>{n}</option>
              ))}
            </select>
          </label>
        </>
      )}
      {d.supportEnabled && user.role !== 'DOCTOR' && (
        <button onClick={() => op('assistance', { enabled: !t.assistance })}>
          {t.assistance ? 'Clear' : 'Flag'} assistance
        </button>
      )}
      <Info error={write.error} />
    </div>
  );
}
