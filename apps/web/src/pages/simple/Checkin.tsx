import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  bodyAreas,
  intakeQuestions,
  simpleSteps as fields,
} from '@medichain/shared';
import {
  type Dept,
  type Hospital,
  type Token,
  useRead,
} from '../../api/client';
import { Icon } from '../../components/Visual';
import intake from '../../i18n/intake.json';
import simple from '../../i18n/simple.json';
import { browserVoice } from '../patient/voice';
import { toggleMode } from './mode';

const words: Record<string, string[]> = { ...intake, ...simple };
const languages = ['English', 'தமிழ்', 'हिन्दी', 'മലയാളം', 'తెలుగు'];
const codes = ['en', 'ta', 'hi', 'ml', 'te'];
const problems = [
  ['Fever', 'M10 14V5a2 2 0 1 1 4 0v9a4 4 0 1 1-4 0M12 9v9m5-13h3m-3 4h2'],
  ['Headache', 'M8 21v-4H5v-4H3l3-5a7 7 0 1 1 12 7v6M13 5l-3 5h4l-3 5'],
  ['Cough', 'M4 21v-5a7 7 0 1 1 10-8l3 4h-3v2h-4l4 3v2H9M18 15h4m-5 3 4 2'],
  [
    'Body pain',
    'M15 5a3 3 0 1 1-6 0 3 3 0 0 1 6 0M5 17l2-7h10l2 7M9 14v8m6-8v8M2 6l2 2m18-2-2 2',
  ],
  [
    'Stomach pain',
    'M10 2v5c0 3 3 3 4 1 6-6 10 6 4 10-5 4-7-4-12 3H3c0-8 7-5 6-9C6 10 7 5 7 2',
  ],
  [
    'Other',
    'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M7 12h.1m4.9 0h.1m4.9 0h.1',
  ],
] as const;
type Destination = { id: string; hospitalId: string; name: string };
type Pass = { tokenNumber: string; qrImage: string };
type Progress = {
  key: string;
  lang: number;
  dest: Destination;
  pass: Pass;
  screen: number;
  urgent: boolean;
  share: boolean;
};
const cache = 'op-mobile';
function waitLabel(range: Token['range']) {
  if (!range) return '—';
  // Very short demo consultations can round both bounds to zero.
  if (range.max === 0) return '< 5 min';
  if (range.min === range.max) return `≈ ${range.max} min`;
  return `${range.min}–${range.max} min`;
}
async function guest<T>(key: string, path: string, body?: object): Promise<T> {
  const r = await fetch('/api/simple/' + path, {
    method: body ? 'POST' : 'GET',
    headers: {
      'Content-Type': 'application/json',
      'X-MediChain-Request': '1',
      'X-Visit-Key': key,
    },
    body: body ? JSON.stringify(body) : undefined,
    keepalive: path === 'end',
  });
  if (!r.ok) throw Error(String(r.status));
  return (r.status === 204 ? undefined : await r.json()) as T;
}
function Picture({ path }: { path: string }) {
  return (
    <svg
      aria-hidden="true"
      width="38"
      height="38"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.65"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d={path} />
    </svg>
  );
}
export function Brand() {
  return (
    <div className="opBrand">
      <span>
        <Icon name="queue" />
      </span>
      MediChain OP
    </div>
  );
}
export function Checkin({ kiosk = false }: { kiosk?: boolean }) {
  const { id } = useParams();
  const [saved] = useState<Progress | undefined>(() =>
    kiosk
      ? undefined
      : (JSON.parse(sessionStorage.getItem(cache) ?? 'null') ?? undefined),
  );
  const [key] = useState(() => saved?.key ?? crypto.randomUUID());
  const [lang, language] = useState(saved?.lang ?? -1);
  const t = (s: string) => words[s]?.[lang - 1] ?? s;
  const [dest, choose] = useState<Destination | undefined>(saved?.dest);
  const [pass, setPass] = useState(saved?.pass);
  const [screen, go] = useState(saved?.screen ?? -3);
  const [name, setName] = useState(''),
    [age, setAge] = useState(''),
    [value, set] = useState('');
  const [urgent, warn] = useState(saved?.urgent ?? false),
    [share, sharing] = useState(saved?.share ?? false);
  const [busy, lock] = useState(false),
    [error, fail] = useState('');
  const [speaking, speak] = useState(false),
    stop = useRef<() => void>();
  const [hospital, select] = useState('');
  const poster = useRead<Destination>('/check-in/' + id, !!id && !dest);
  const hospitals = useRead<Hospital[]>('/hospitals', !id && !dest);
  const hospitalId = hospital || hospitals.data?.[0]?.id || '';
  const departments = useRead<Dept[]>(
    `/hospitals/${hospitalId}/departments`,
    !!hospitalId && !dest,
  );
  const live = useQuery({
    queryKey: ['guest-ticket', pass?.tokenNumber],
    queryFn: () => guest<Token>(key, 'ticket'),
    enabled: !!pass,
    refetchInterval: 5000,
    retry: false,
    gcTime: 0,
  });
  const closed =
    !!live.data &&
    ['COMPLETED', 'CANCELLED', 'NO_SHOW'].includes(live.data.status);
  const expired = !!live.error && ['401', '404'].includes(live.error.message);
  const done = screen === 13 || closed;
  const ticket = done || screen === 5;
  const emergency = 'Please tell hospital staff now. Do not wait.';
  function reset() {
    sessionStorage.removeItem(cache);
    document.body.hidden = true;
    void guest(key, 'end', {}).catch(() => {});
    location.replace(kiosk ? location.pathname : '/');
  }
  useEffect(() => {
    document.documentElement.lang = codes[lang] ?? 'en';
    if (!kiosk && pass && dest)
      sessionStorage.setItem(
        cache,
        JSON.stringify({ key, pass, dest, screen, lang, urgent, share }),
      );
  }, [key, kiosk, lang, pass, dest, screen, urgent, share]);
  useEffect(() => {
    if (!kiosk) return;
    // Kiosks never persist the tab key or QR. Clear abandoned sessions too.
    sessionStorage.clear();
    let timer: number;
    const arm = () => {
      clearTimeout(timer);
      if (lang >= 0) timer = window.setTimeout(reset, done ? 45000 : 90000);
    };
    const hide = () => {
      document.body.hidden = true;
      void guest(key, 'end', {}).catch(() => {});
    };
    const show = (e: PageTransitionEvent) => {
      if (e.persisted) location.reload();
    };
    arm();
    window.addEventListener('pointerdown', arm);
    window.addEventListener('keydown', arm);
    window.addEventListener('pagehide', hide);
    window.addEventListener('pageshow', show);
    return () => {
      clearTimeout(timer);
      window.removeEventListener('pointerdown', arm);
      window.removeEventListener('keydown', arm);
      window.removeEventListener('pagehide', hide);
      window.removeEventListener('pageshow', show);
    };
  }, [kiosk, key, lang, done]);
  useEffect(() => {
    window.scrollTo(0, 0);
    document
      .querySelector<HTMLElement>('.opPage h1')
      ?.focus({ preventScroll: true });
    return () => stop.current?.();
  }, [screen, lang, dest]);
  useEffect(() => {
    if (poster.data && !dest) choose(poster.data);
  }, [poster.data, dest]);
  async function send(
    data:
      | { share: boolean }
      | { value: string | number | boolean | null }
      | { submit: true },
  ) {
    if (busy) return;
    if ('value' in data && data.value === true) warn(true);
    lock(true);
    fail('');
    try {
      if ('share' in data) {
        if (!dest) return;
        const response = await guest<Pass>(key, 'start', {
          ...data,
          name: name.trim(),
          age: Number(age),
          hospitalId: dest.hospitalId,
          departmentId: dest.id,
        });
        setPass(response);
        sharing(data.share);
        setName('');
        setAge('');
        go(data.share ? 0 : 13);
      } else if ('submit' in data) {
        await guest(key, 'answer', data);
        void live.refetch();
        go(13);
      } else {
        const result = await guest<{ step: number }>(key, 'answer', {
          ...data,
          step: screen > 5 ? screen - 1 : screen,
        });
        if (result.step === 5) void live.refetch();
        go(result.step > 5 ? result.step + 1 : result.step);
        set('');
        speak(false);
      }
    } catch (e) {
      fail(
        !pass && e instanceof Error && e.message === '409'
          ? 'Check-in unavailable. Please ask reception.'
          : 'Not saved. Retry or tell staff directly.',
      );
    } finally {
      lock(false);
    }
  }
  const answer = (v: string | number | boolean | null) =>
    void send({ value: v });
  const title = (s: string) => <h1 tabIndex={-1}>{t(s)}</h1>;
  const next = (fn: () => void, label = 'Continue') => (
    <button className="primary" onClick={fn}>
      {t(label)} <Icon name="arrow" />
    </button>
  );
  const step = screen > 5 ? screen - 1 : screen;
  let content: ReactNode;
  if (expired)
    content = (
      <>
        {title('Session ended')}
        <p>Please check with reception before requesting another ticket.</p>
        <button onClick={reset}>{t('Done')}</button>
      </>
    );
  else if (lang < 0)
    content = (
      <>
        {title('Choose your language')}
        <p>भाषा चुनें · மொழியைத் தேர்வு செய்யவும்</p>
        {languages.map((l, i) => (
          <button key={l} lang={codes[i]} onClick={() => language(i)}>
            {l}
            <Icon name="arrow" />
          </button>
        ))}
      </>
    );
  else if (!dest)
    content = id ? (
      <p>
        {poster.error ? 'Check-in unavailable. Please ask reception.' : '…'}
      </p>
    ) : (
      <>
        {title('Choose a department')}
        {hospitals.data && hospitals.data.length > 1 ? (
          <select
            aria-label="Hospital"
            value={hospitalId}
            onChange={(e) => select(e.target.value)}
          >
            {hospitals.data.map((h) => (
              <option key={h.id} value={h.id}>
                {h.name}
              </option>
            ))}
          </select>
        ) : (
          <p>{hospitals.data?.[0]?.name}</p>
        )}
        {departments.data?.map((d) => (
          <button
            key={d.id}
            disabled={!d.tokenIssuanceOpen}
            onClick={() => choose({ id: d.id, hospitalId, name: d.name })}
          >
            {d.name}
            {!d.tokenIssuanceOpen ? ' · Closed' : <Icon name="arrow" />}
          </button>
        ))}
        {(hospitals.error ||
          departments.error ||
          (!hospitals.data?.length && !hospitals.isPending) ||
          departments.data?.length === 0) && (
          <p>Check-in unavailable. Please ask reception.</p>
        )}
      </>
    );
  else if (screen < -1) {
    const question = screen === -3 ? 'What is your name?' : 'How old are you?';
    content = (
      <form
        key={screen}
        autoComplete="off"
        onSubmit={(e) => {
          e.preventDefault();
          if (screen === -3 && !name.trim()) return;
          go(screen + 1);
        }}
      >
        {title(question)}
        {screen === -3 ? (
          <input
            aria-label={t(question)}
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            maxLength={80}
            autoComplete="off"
            spellCheck={false}
          />
        ) : (
          <input
            aria-label={t(question)}
            required
            type="number"
            inputMode="numeric"
            min="0"
            max="120"
            value={age}
            onChange={(e) => setAge(e.target.value)}
          />
        )}
        <button className="primary">
          {t('Continue')} <Icon name="arrow" />
        </button>
      </form>
    );
  } else if (screen === -1)
    content = (
      <>
        <Icon name="shield" />
        {title('Share my details with my care team')}
        <p>
          {t(
            'Your assigned doctor and nurse can review your answers during this visit.',
          )}
        </p>
        {next(() => void send({ share: true }), 'I agree')}
        <button onClick={() => void send({ share: false })}>
          {t('Ticket only · Do not share')}
        </button>
      </>
    );
  else if (ticket && pass)
    content = (
      <div className="opTicket">
        {title('Your OP ticket')}
        <strong>{pass.tokenNumber}</strong>
        <img src={pass.qrImage} alt="Ticket QR" width={170} height={170} />
        <div aria-live="polite">
          {live.error ? (
            <p>{t('Reconnect to continue.')}</p>
          ) : (
            live.data && (
              <>
                <b>
                  {t(
                    live.data.status === 'WAITING'
                      ? 'Waiting'
                      : live.data.status === 'CALLED'
                        ? 'You have been called'
                        : live.data.status.replaceAll('_', ' '),
                  )}
                </b>
                {live.data.status === 'WAITING' && (
                  <>
                    <div className="opStats">
                      <div>
                        {t('People ahead')}
                        <b>{live.data.ahead}</b>
                      </div>
                      <div>
                        {t('Approximate wait')}
                        <b>{waitLabel(live.data.range)}</b>
                      </div>
                    </div>
                    <small>{t('Time may vary.')}</small>
                  </>
                )}
              </>
            )
          )}
        </div>
        {done ? (
          <>
            {share && screen === 13 && <p>✓ {t('Answers shared')}</p>}
            {kiosk && <p>Keep your number. Clears after 45 seconds.</p>}
            <button onClick={reset}>{t('Done')}</button>
          </>
        ) : (
          next(() => go(6), 'Tell us how you feel')
        )}
        <small>
          A QR code identifies a token, not a person. Verify identity per
          hospital procedure.
        </small>
      </div>
    );
  else if (step < 5)
    content = (
      <>
        <b>
          {t('Safety check')} · {step + 1} / 5
        </b>
        <progress max={5} value={step + 1} aria-label={t('Safety check')} />
        {title(intakeQuestions[step]!)}
        <button className="bigChoice" onClick={() => answer(true)}>
          {t('Yes')}
        </button>
        <button className="bigChoice" onClick={() => answer(false)}>
          {t('No')}
        </button>
      </>
    );
  else if (screen === 12)
    content = (
      <>
        {title('Submit form')}
        <p>
          {t(
            'Your assigned doctor and nurse can review your answers during this visit.',
          )}
        </p>
        {next(() => void send({ submit: true }), 'Submit form')}
      </>
    );
  else
    content = (
      <>
        <b>
          {t('Tell us how you feel')} · {step - 4} / 6
        </b>
        <progress
          max={6}
          value={step - 4}
          aria-label={t('Tell us how you feel')}
        />
        {title(step === 8 ? 'How long?' : intakeQuestions[fields[step]!]!)}
        {step === 5 && (
          <div className="opChoices">
            {problems.map(([label, path]) => (
              <button
                key={label}
                onClick={() =>
                  label === 'Other'
                    ? document.querySelector('textarea')?.focus()
                    : answer(label)
                }
              >
                <Picture path={path} />
                {t(label)}
              </button>
            ))}
          </div>
        )}
        {step === 6 && (
          <div className="opChoices">
            {bodyAreas.map((a) => (
              <button key={a} onClick={() => answer(a)}>
                {t(a)}
              </button>
            ))}
          </div>
        )}
        {step === 7 && (
          <>
            <p>{t('0 = no pain · 10 = worst pain')}</p>
            <div className="opScale">
              {Array.from({ length: 11 }, (_, i) => (
                <button key={i} onClick={() => answer(i)}>
                  {i}
                </button>
              ))}
            </div>
          </>
        )}
        {step === 8 && (
          <div className="opChoices">
            {['Today', 'Days', 'Weeks', 'Longer'].map((v) => (
              <button key={v} onClick={() => answer(v)}>
                {t(v)}
              </button>
            ))}
          </div>
        )}
        {step >= 9 && (
          <div className="opChoices">
            {['None', 'Not sure'].map((v) => (
              <button key={v} onClick={() => answer(v)}>
                {t(v)}
              </button>
            ))}
          </div>
        )}
        {(step === 5 || step >= 8) && (
          <>
            <textarea
              rows={2}
              aria-label={t('Type your answer')}
              autoComplete="off"
              spellCheck={false}
              placeholder={t('Type your answer')}
              maxLength={400}
              value={value}
              onChange={(e) => set(e.target.value)}
            />
            {browserVoice && (
              <>
                <button
                  onClick={() => {
                    if (speaking) {
                      stop.current?.();
                      speak(false);
                      return;
                    }
                    speak(true);
                    const failed = () => {
                      speak(false);
                      fail('Type your answer');
                    };
                    try {
                      stop.current = browserVoice?.(
                        set,
                        () => speak(false),
                        failed,
                      );
                    } catch {
                      failed();
                    }
                  }}
                >
                  <Icon name="queue" />
                  {t(speaking ? 'Stop' : 'Speak')}
                </button>
                <small>
                  {t('Voice may leave your device. Use fictional data only.')}
                </small>
              </>
            )}
            {value.trim() && next(() => answer(value.trim()))}
          </>
        )}
        <button className="plain" onClick={() => answer(null)}>
          {t('Skip')}
        </button>
      </>
    );
  return (
    <div className="opSimple">
      <div className="opBar">
        <Brand />
        <small>{t('Synthetic data only')}</small>
      </div>
      <main className="opPage" id="content">
        {dest && (
          <div className="opMeta">
            <Icon name="ticket" />
            {dest.name}
            {pass && (urgent || screen >= 5) && ` · ${pass.tokenNumber}`}
          </div>
        )}
        {urgent && !closed && !expired && (
          <div className="opUrgent" role="alert">
            ⚠ {t(emergency)}
          </div>
        )}
        {live.data?.status === 'CALLED' && !ticket && (
          <p role="alert">
            {t('You have been called')} · {pass?.tokenNumber}
          </p>
        )}
        {error && <p role="alert">{t(error)}</p>}
        <fieldset disabled={busy} key={`${lang}-${screen}`} aria-busy={busy}>
          {content}
        </fieldset>
        {screen < 0 && lang >= 0 && (
          <button
            disabled={busy}
            className="plain"
            onClick={() => {
              fail('');
              if (screen > -3) go(screen - 1);
              else if (!id && dest) choose(undefined);
              else language(-1);
            }}
          >
            ← {t('Back')}
          </button>
        )}
        {!kiosk && lang < 0 && (
          <div className="opLinks">
            <a href="/login">Sign in</a>
            <a href="/kiosk">Kiosk</a>
            <button className="plain" onClick={toggleMode}>
              Advanced
            </button>
          </div>
        )}
        {kiosk && !done && lang >= 0 && (
          <button className="plain" onClick={reset}>
            Clear kiosk
          </button>
        )}
      </main>
    </div>
  );
}
