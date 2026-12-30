import { useEffect, useRef, useState } from 'react';
import {
  label,
  languages,
  plan,
  warnings,
  type Answers,
  type Lang,
} from '@medichain/shared';
import type { Html5Qrcode } from 'html5-qrcode';
import { useSpeech } from './speech';
import words from './words.json';
import './one.css';
const names = ['English', 'தமிழ்', 'മലയാളം', 'हिन्दी'];
const translate = (k: string, l: Lang) =>
  (words as Record<string, string[]>)[k]?.[languages.indexOf(l)] ?? label(k, l);
type Card = {
  key: string;
  name: string;
  code: string;
  last?: string;
  qr?: string;
};
type Ticket = {
  tokenNumber?: string;
  qrImage?: string;
  ahead?: number;
  range?: { min: number; max: number };
};
const post = async <T,>(path: string, data: unknown): Promise<T> => {
  const r = await fetch('/api/one/kiosk/' + path, {
    method: 'POST',
    headers: { 'X-MediChain-Request': '1', 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
    keepalive: true,
  });
  if (!r.ok) throw Error(String(r.status));
  return r.status === 204 ? (undefined as T) : r.json();
};
function Scanner({
  done,
  t,
}: {
  done: (id: string) => void;
  t: (s: string) => string;
}) {
  const reader = useRef<Html5Qrcode>(),
    [failed, error] = useState(false),
    alive = useRef(true);
  useEffect(
    () => () => {
      alive.current = false;
      if (reader.current?.isScanning)
        void reader.current.stop().catch(() => {});
    },
    [],
  );
  async function scan(file?: File) {
    try {
      const { Html5Qrcode } = await import('html5-qrcode');
      if (!alive.current) return;
      const r = (reader.current ??= new Html5Qrcode('camera'));
      if (r.isScanning) await r.stop();
      const found = (s: string) => {
        if (alive.current && /^[\da-f]{24}$/i.test(s)) done(s);
        else error(true);
      };
      if (file) found(await r.scanFile(file, false));
      else {
        await r.start(
          { facingMode: 'environment' },
          { fps: 8 },
          found,
          () => {},
        );
        if (!alive.current) await r.stop();
      }
    } catch {
      error(true);
    }
  }
  return (
    <>
      <div id="camera" />
      <div className="actions">
        <button onClick={() => void scan()}>▦ {t('scan')}</button>
        <label className="file">
          ▧ {t('id')}
          <input
            type="file"
            accept="image/*"
            onChange={(e) => void scan(e.target.files?.[0])}
          />
        </label>
      </div>
      {failed && <p role="alert">{t('manual')}</p>}
    </>
  );
}
export function Kiosk() {
  const [epoch, reset] = useState(0);
  return <Session key={epoch} reset={() => reset((n) => n + 1)} />;
}
function Session({ reset }: { reset: () => void }) {
  const [step, go] = useState('start'),
    [lang, setLang] = useState<Lang>('en'),
    [identity, person] = useState<Record<string, string>>({}),
    [returning, known] = useState(false);
  const [card, setCard] = useState<Card>(),
    [ticket, setTicket] = useState<Ticket>(),
    [answers, setAnswers] = useState<Answers>({}),
    [busy, lock] = useState(false),
    [error, fail] = useState(''),
    [urgent, warn] = useState(false),
    [help, showHelp] = useState(false),
    [idle, warning] = useState(false);
  const [editing, edit] = useState(false),
    [value, set] = useState(''),
    [picked, select] = useState<string[]>([]);
  const t = (k: string) => translate(k, lang);
  const list = plan(answers),
    q = list.find((v) => v.id === step),
    idx = list.findIndex((v) => v.id === step);
  const order = returning
    ? ['code', 'year']
    : ['name', 'age', 'year', 'gender', 'mobile'];
  const choices =
    step === 'language'
      ? [...languages]
      : step === 'gender'
        ? ['male', 'female', 'other', 'private']
        : ['card', 'consent'].includes(step)
          ? ['yes', 'no']
          : (q?.options ??
            (step === 'pain'
              ? Array.from({ length: 11 }, (_, i) => String(i))
              : []));
  const display = (v: string) =>
    step === 'language' ? names[languages.indexOf(v as Lang)]! : t(v);
  const answerText = (k: string) =>
    answers[k]
      ?.map((v) =>
        list.find((x) => x.id === k)?.type === 'text' && v !== 'none'
          ? v
          : t(v),
      )
      .join(', ') ?? '';
  const readback =
    step === 'review'
      ? list.map((v) => `${t(v.id)} ${answerText(v.id)}`).join('. ')
      : '';
  const prompt =
    step === 'start'
      ? ''
      : `${urgent ? t('alert') + ' ' : ''}${t(step)} ${choices.map(display).join(', ')} ${readback}`;
  const voice = useSpeech(
    lang,
    prompt,
    !['ticket', 'code'].includes(step),
    step === 'language',
  );
  const session = useRef<Card>(),
    expired = useRef(false);
  function finish() {
    expired.current = true;
    voice.stop();
    if (session.current)
      void post('end', { key: session.current.key }).catch(() => {});
    reset();
  }
  useEffect(() => {
    if (step === 'start') return;
    let a: number, b: number;
    function refresh() {
      clearTimeout(a);
      clearTimeout(b);
      warning(false);
      a = window.setTimeout(
        () => warning(true),
        step === 'ticket' ? 30000 : 75000,
      );
      b = window.setTimeout(finish, step === 'ticket' ? 45000 : 90000);
    }
    refresh();
    window.addEventListener('pointerdown', refresh);
    window.addEventListener('keydown', refresh);
    return () => {
      clearTimeout(a);
      clearTimeout(b);
      window.removeEventListener('pointerdown', refresh);
      window.removeEventListener('keydown', refresh);
    };
  }, [step]);
  function move(next: string, a = answers) {
    voice.stop();
    voice.accept();
    showHelp(false);
    fail('');
    const existing = a[next] ?? [];
    select(existing);
    set(step === 'card' ? '' : (identity[next] ?? existing[0] ?? ''));
    go(next);
    window.scrollTo(0, 0);
  }
  async function task(fn: () => Promise<void>) {
    if (busy) return;
    lock(true);
    fail('');
    voice.stop();
    try {
      await fn();
    } catch (e) {
      const status = (e as Error).message;
      fail(
        !card && status === '409'
          ? 'duplicate'
          : !card && ['400', '404'].includes(status)
            ? 'invalid'
            : 'error',
      );
    } finally {
      lock(false);
    }
  }
  function field(text: string) {
    const data = { ...identity, [step]: text.trim() };
    person(data);
    const next = order[order.indexOf(step) + 1];
    if (next) return move(next);
    void task(async () => {
      const who = returning
        ? { code: data.code, year: Number(data.year) }
        : { ...data, year: Number(data.year), age: Number(data.age) };
      const result = await post<Card>('card', { person: who, lang });
      if (expired.current) {
        await post('end', { key: result.key });
        return;
      }
      session.current = result;
      setCard(result);
      move('id');
    });
  }
  async function progress(a: Answers, submit = false, share = true) {
    const result = await post<Ticket>('progress', {
      key: card!.key,
      answers: a,
      share,
      submit,
    });
    if (result.tokenNumber) setTicket(result);
    if (submit) move('ticket');
  }
  function cleaned(values: string[]) {
    const next = { ...answers, [step]: values };
    for (const key of Object.keys(next)) {
      const question = plan(next).find((x) => x.id === key);
      if (!question) {
        delete next[key];
        continue;
      }
      if (question.options) {
        next[key] = next[key]!.filter((v) => question.options!.includes(v));
        if (!next[key]!.length) delete next[key];
      }
    }
    return next;
  }
  function answer(values: string[]) {
    const a = cleaned(values);
    if (warnings(a).length) warn(true);
    void task(async () => {
      await progress(a);
      setAnswers(a);
      const questions = plan(a);
      const next = questions.find((v) => !a[v.id])?.id ?? 'review';
      const destination = editing
        ? next
        : (questions[questions.findIndex((v) => v.id === step) + 1]?.id ??
          next);
      if (destination === 'review') edit(false);
      move(destination, a);
    });
  }
  function choose(v: string) {
    voice.stop();
    voice.accept();
    if (step === 'language') {
      setLang(v as Lang);
      move('card');
    } else if (step === 'card') {
      known(v === 'yes');
      person({});
      move(v === 'yes' ? 'code' : 'name');
    } else if (step === 'consent')
      void task(async () => {
        await progress({}, v === 'no', v === 'yes');
        if (v === 'yes') move('problem');
      });
    else if (!q) field(v);
    else if (q.type === 'many') {
      const values = picked.includes(v)
        ? picked.filter((x) => x !== v)
        : v === 'none'
          ? ['none']
          : [...picked.filter((x) => x !== 'none'), v];
      select(values);
      if (values.includes(v) && q.urgent?.includes(v)) {
        warn(true);
        void task(() => progress(cleaned(values)));
      }
    } else answer([v]);
  }
  function back() {
    if (step === 'ticket' || step === 'language' || step === 'id')
      return finish();
    if (step === 'consent') return move('id');
    if (step === 'review') return move(list.at(-1)!.id);
    if (step === 'card') return move('language');
    if (q) {
      if (idx > 0) return move(list[idx - 1]!.id);
      return finish();
    }
    move(order[order.indexOf(step) - 1] ?? 'card');
  }
  function spoken() {
    const raw = voice.heard.trim().replace(/[.?!।]$/, '');
    const text = numeric
      ? raw
          .replace(/[\s-]/g, '')
          .replace(/[०-९௦-௯൦-൯]/g, (d) => String((d.charCodeAt(0) % 16) - 6))
      : raw;
    if (['review', 'id'].includes(step)) {
      if (
        [t('confirm'), t('yes')].some(
          (s) => s.toLowerCase() === text.toLowerCase(),
        )
      ) {
        voice.accept();
        if (step === 'id') move('consent');
        else void task(() => progress(answers, true));
        return;
      }
      return voice.retry();
    }
    if (step === 'language') {
      const i = ['english', 'tamil', 'malayalam', 'hindi'].indexOf(
        text.toLowerCase(),
      );
      if (i >= 0) return choose(languages[i]!);
    }
    if (
      q?.type === 'many' &&
      [t('next'), t('yes')].some(
        (s) => s.toLowerCase() === text.toLowerCase(),
      ) &&
      picked.length
    )
      return answer(picked);
    if (step === 'temp' && text.toLowerCase() === t('unknown').toLowerCase())
      return choose('unknown');
    const option = choices.find((v) =>
      [display(v), label(v), v].some(
        (s) => s.toLowerCase() === text.toLowerCase(),
      ),
    );
    if (option) {
      choose(option);
      if (q?.type === 'many' && !q.urgent?.includes(option)) voice.repeat();
      return;
    }
    if (choices.length) return voice.retry();
    voice.accept();
    set(text);
    if (q) answer([text]);
    else field(text);
  }
  const numeric = ['age', 'year', 'mobile', 'days', 'temp'].includes(step);
  const range = ticket?.range;
  const header = (
    <header>
      <strong>
        <i>✚</i> MediChain OP
      </strong>
      <span>Demo · {t('demo')}</span>
    </header>
  );
  return (
    <div className={'kiosk ' + (step === 'start' ? 'welcome' : '')} lang={lang}>
      {header}
      <main>
        {step === 'start' ? (
          <div className="hero">
            <div className="voiceOrb" aria-hidden="true">
              {[16, 38, 62, 32, 52, 76, 42, 22, 12].map((h, i) => (
                <b key={i} style={{ height: h }} />
              ))}
            </div>
            <p className="overline">DemoCare Hospital</p>
            <h1>Welcome</h1>
            <p>Get your OP ticket by voice or touch.</p>
            <button className="primary start" onClick={() => move('language')}>
              Tap to start <span>→</span>
            </button>
            <p className="languages">{names.join('  ·  ')}</p>
          </div>
        ) : (
          <section className="panel">
            {urgent && (
              <div className="danger" role="alert">
                ⚠ {t('alert')} {ticket?.tokenNumber}
                <small>{t('rules')}</small>
              </div>
            )}
            <div className="assist">
              <button onClick={voice.touch}>
                {t(voice.mode)}{' '}
                {voice.listening && (
                  <span className="wave">▂▆▃▇▂ {t('listen')}</span>
                )}
              </button>
              {voice.mode !== 'touch' && (
                <button onClick={voice.touch}>{t('touch')}</button>
              )}
            </div>
            {q && (
              <progress
                max={list.length}
                value={idx + 1}
                aria-label={t(step)}
              />
            )}
            <h1 aria-live="polite">{t(step)}</h1>
            <fieldset disabled={busy}>
              {voice.heard && (
                <div className="heard">
                  {t('said')}: {voice.heard}
                  <div className="actions">
                    <button className="primary" onClick={spoken}>
                      {t('yes')}
                    </button>
                    <button onClick={voice.retry}>{t('retry')}</button>
                  </div>
                </div>
              )}
              {step === 'id' && card && (
                <>
                  <div className="printable">
                    <h2>{card.name}</h2>
                    {card.qr && <img src={card.qr} alt={t('id')} />}
                    <code>{card.code}</code>
                    {card.last && (
                      <p>
                        {t('last')}: {card.last}
                      </p>
                    )}
                  </div>
                  {card.qr && (
                    <>
                      <p>{t('keep')}</p>
                      <button onClick={() => window.print()}>
                        {t('print')}
                      </button>
                    </>
                  )}
                  <button
                    className="primary wide"
                    onClick={() => move('consent')}
                  >
                    {t('confirm')}
                  </button>
                </>
              )}
              {q?.type === 'many' && <p>{t('multi')}</p>}
              {choices.length > 0 && (
                <div className={'choices ' + (step === 'pain' ? 'scale' : '')}>
                  {choices.map((v) => (
                    <button
                      key={v}
                      aria-pressed={picked.includes(v)}
                      onClick={() => choose(v)}
                    >
                      {picked.includes(v) ? '✓ ' : ''}
                      {display(v)}
                    </button>
                  ))}
                </div>
              )}
              {q?.type === 'many' && (
                <button
                  className="primary wide"
                  disabled={!picked.length}
                  onClick={() => answer(picked)}
                >
                  {t('next')}
                </button>
              )}
              {step === 'code' && <Scanner done={field} t={t} />}
              {!choices.length && (q || order.includes(step)) && (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (value.trim()) choose(value.trim());
                  }}
                >
                  <input
                    aria-label={t(step)}
                    autoComplete="off"
                    maxLength={
                      step === 'mobile' ? 10 : step === 'name' ? 80 : 250
                    }
                    inputMode={
                      step === 'temp' ? 'decimal' : numeric ? 'numeric' : 'text'
                    }
                    value={value}
                    onFocus={voice.stop}
                    onChange={(e) => set(e.target.value)}
                  />
                  <div className="actions">
                    {q?.type === 'text' &&
                      step !== 'describe' &&
                      step !== 'since' &&
                      step !== 'where' && (
                        <button type="button" onClick={() => choose('none')}>
                          {t('none')}
                        </button>
                      )}
                    {step === 'temp' && (
                      <button type="button" onClick={() => choose('unknown')}>
                        {t('unknown')}
                      </button>
                    )}
                    <button className="primary" disabled={!value.trim()}>
                      {t('next')}
                    </button>
                  </div>
                </form>
              )}
              {step === 'review' && (
                <>
                  {list.map((v) => (
                    <div className="row" key={v.id}>
                      <div>
                        {t(v.id)}
                        <strong>{answerText(v.id)}</strong>
                      </div>
                      <button
                        onClick={() => {
                          edit(true);
                          move(v.id);
                        }}
                      >
                        {t('change')}
                      </button>
                    </div>
                  ))}
                  <button
                    className="primary wide"
                    onClick={() => void task(() => progress(answers, true))}
                  >
                    {t('confirm')}
                  </button>
                </>
              )}
              {step === 'ticket' && ticket && (
                <>
                  <div className="printable">
                    <strong className="number">{ticket.tokenNumber}</strong>
                    {t('gm')}
                    <img src={ticket.qrImage} alt={t('ticket')} />
                    <div className="stats">
                      <div>
                        {t('ahead')}
                        <strong>{ticket.ahead}</strong>
                      </div>
                      <div>
                        {t('wait')}
                        <strong>
                          {range
                            ? range.max === 0
                              ? '< 5'
                              : `${range.min}–${range.max}`
                            : '—'}
                        </strong>
                      </div>
                    </div>
                  </div>
                  <div className="actions">
                    <button onClick={() => window.print()}>{t('print')}</button>
                    <button className="primary" onClick={finish}>
                      {t('finish')}
                    </button>
                  </div>
                </>
              )}
            </fieldset>
            {busy && <p role="status">•••</p>}
            {error && <p role="alert">{t(error)}</p>}
          </section>
        )}
        {help && (
          <p className="help" role="status">
            {t('assistance')}
          </p>
        )}
        {idle && (
          <button
            className="warning"
            role="alert"
            onClick={() => warning(false)}
          >
            {t('warning')}
          </button>
        )}
      </main>
      <footer>
        <button disabled={busy || step === 'start'} onClick={back}>
          ← {t('back')}
        </button>
        <button
          onClick={() => {
            if (step === 'start') {
              window.speechSynthesis?.speak(
                new SpeechSynthesisUtterance('Tap to start'),
              );
            } else voice.repeat();
          }}
        >
          ↻ {t('repeat')}
        </button>
        <button onClick={() => showHelp(!help)}>ⓘ {t('help')}</button>
      </footer>
    </div>
  );
}
