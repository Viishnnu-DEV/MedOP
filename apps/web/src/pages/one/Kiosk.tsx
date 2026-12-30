import { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  AudioLines,
  Check,
  Delete,
  Download,
  Gauge,
  HelpCircle,
  Loader2,
  Mic,
  Plus,
  Printer,
  QrCode,
  RotateCcw,
  Upload,
} from 'lucide-react';
import {
  analyzeSpeech,
  label,
  languages,
  plan,
  warnings,
  validName,
  validYear,
  type Answers,
  type Lang,
} from '@medichain/shared';
import type { Html5Qrcode } from 'html5-qrcode';
import { Dropdown } from './Dropdown';
import { useSpeech } from './speech';
import { digits, spokenDigits } from './numbers';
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
        <button type="button" onClick={() => void scan()}>
          <QrCode size={20} aria-hidden="true" />
          {t('scan')}
        </button>
        <label className="file">
          <Upload size={20} aria-hidden="true" />
          {t('id')}
          <input
            type="file"
            accept="image/*"
            onChange={(e) => void scan(e.target.files?.[0])}
          />
        </label>
      </div>
      {failed && (
        <p className="errorText" role="alert">
          <AlertTriangle size={18} aria-hidden="true" />
          {t('manual')}
        </p>
      )}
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
    [picked, select] = useState<string[]>([]),
    [tellText, setTellText] = useState(''),
    [tellError, setTellError] = useState(''),
    [slow, setSlow] = useState(false);
  function downloadImage(dataUrl: string | undefined, filename: string) {
    if (!dataUrl) return;
    const link = document.createElement('a');
    link.href = dataUrl;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
  }
  const t = (k: string) => translate(k, lang);
  const questionsFor = (a: Answers) => plan(a, !!card?.last);
  const list = questionsFor(answers),
    q = list.find((v) => v.id === step),
    idx = list.findIndex((v) => v.id === step);
  const order = returning
    ? ['code', 'year']
    : ['name', 'year', 'gender', 'mobile'];
  const choices =
    step === 'language'
      ? [...languages]
      : step === 'gender'
        ? ['male', 'female', 'other', 'private']
        : ['card', 'consent', 'confirmEmergency'].includes(step)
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
  const heading =
    step === 'days' && answers.problem?.includes('fever')
      ? t('askDaysFever')
      : t(step);
  const prompt =
    step === 'start'
      ? ''
      : `${urgent ? t('alert') + ' ' : ''}${heading} ${choices.map(display).join(', ')} ${readback}`;
  const voice = useSpeech(
    lang,
    prompt,
    !['ticket', 'code'].includes(step),
    step === 'language',
    slow,
  );
  const numeric = ['year', 'mobile', 'days', 'temp', 'pain'].includes(step);
  const [correction, correct] = useState<string>();
  const heard =
    correction ??
    (numeric
      ? spokenDigits(voice.heard, lang)
      : voice.heard.trim().replace(/[.?!।]$/, ''));
  const input = useRef<HTMLInputElement>(null);
  const usedVoice = !!voice.heard && step !== 'tell';
  useEffect(() => {
    correct(undefined);
    if (step === 'tell' && voice.heard.trim()) {
      setTellText((prev) =>
        prev ? `${prev} ${voice.heard.trim()}` : voice.heard.trim(),
      );
      voice.accept();
    }
  }, [voice.heard, step, lang]);
  useEffect(() => {
    document.title = t('brand') + ' · ' + t('badge');
    if (step !== 'start' && step !== 'language')
      document.documentElement.lang = lang;
  }, [lang, step]);
  function update(text: string) {
    voice.stop();
    fail('');
    if (usedVoice) correct(text);
    else set(text);
  }
  function invalid(key = 'unclear') {
    fail(key);
    input.current?.focus();
  }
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
    if (step === 'name' && !validName(text)) return invalid('badName');
    if (step === 'year' && !validYear(text)) return invalid('badYear');
    if (step === 'mobile' && !/^\d{10}$/.test(text)) return invalid();
    if (step === 'code' && !/^[a-f0-9]{24}$/i.test(text)) return invalid();
    const data = { ...identity, [step]: text.trim() };
    person(data);
    const next = order[order.indexOf(step) + 1];
    if (next) return move(next);
    void task(async () => {
      const who = returning
        ? { code: data.code, year: Number(data.year) }
        : { ...data, year: Number(data.year) };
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
  async function progress(
    a: Answers,
    submit = false,
    share = true,
    extra?: { tellText?: string; forceAlert?: boolean },
  ) {
    const result = await post<Ticket>('progress', {
      key: card!.key,
      lang,
      answers: a,
      share,
      submit,
      ...(extra?.tellText ? { tellText: extra.tellText } : {}),
      ...(extra?.forceAlert ? { forceAlert: true } : {}),
    });
    if (result.tokenNumber) setTicket(result);
    if (submit) move('ticket');
  }
  function submitTell() {
    const spokenRaw = tellText.trim();
    if (!spokenRaw) {
      setTellError('unclear');
      return;
    }
    setTellError('');
    voice.stop();
    const analysis = analyzeSpeech(spokenRaw, lang, !!card?.last);
    const next: Answers = { ...answers };
    if (analysis.extracted.problem?.length)
      next.problem = analysis.extracted.problem;
    if (analysis.extracted.days) next.days = [analysis.extracted.days];
    if (analysis.extracted.illnesses)
      next.history = [analysis.extracted.illnesses];
    if (analysis.extracted.medicines)
      next.medicines = [analysis.extracted.medicines];
    if (analysis.extracted.allergies)
      next.allergies = [analysis.extracted.allergies];
    const hasAlert =
      analysis.emergency.status === 'alert' || warnings(next).length > 0;
    if (hasAlert) warn(true);
    void task(async () => {
      await progress(next, false, true, { tellText: spokenRaw });
      setAnswers(next);
      if (analysis.emergency.status === 'unclear') {
        move('confirmEmergency', next);
        return;
      }
      const questions = questionsFor(next);
      const nextStep =
        questions.find((v) => !next[v.id])?.id ?? 'review';
      move(nextStep, next);
    });
  }
  function cleaned(values: string[]) {
    const next = { ...answers, [step]: values };
    for (const key of Object.keys(next)) {
      const question = questionsFor(next).find((x) => x.id === key);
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
    if (
      !values[0]?.trim() ||
      (step === 'days' && !/^\d{1,4}$/.test(values[0])) ||
      (step === 'temp' &&
        values[0] !== 'unknown' &&
        !/^\d{1,2}(\.\d)?$/.test(values[0]))
    )
      return invalid();
    const a = cleaned(values);
    if (warnings(a).length) warn(true);
    void task(async () => {
      await progress(a);
      setAnswers(a);
      const questions = questionsFor(a);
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
    if (choices.length) voice.accept();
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
        if (v === 'yes') move(card?.last ? 'changes' : 'tell');
      });
    else if (step === 'confirmEmergency') {
      if (v === 'yes') {
        warn(true);
        void task(async () => {
          await progress(answers, false, true, {
            tellText,
            forceAlert: true,
          });
          const questions = questionsFor(answers);
          move(questions.find((x) => !answers[x.id])?.id ?? 'review', answers);
        });
      } else {
        const questions = questionsFor(answers);
        move(questions.find((x) => !answers[x.id])?.id ?? 'review', answers);
      }
    } else if (!q) field(v);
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
    if (step === 'tell') return move('consent');
    if (step === 'confirmEmergency') return move('tell');
    if (step === 'review') return move(list.at(-1)!.id);
    if (step === 'card') return move('language');
    if (q) {
      if (idx > 0) return move(list[idx - 1]!.id);
      return move('tell');
    }
    move(order[order.indexOf(step) - 1] ?? 'card');
  }
  function spoken() {
    const text = heard.trim();
    if (!text) return invalid();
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
      return invalid();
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
    const option = choices.find(
      (v) => display(v).toLowerCase() === text.toLowerCase(),
    );
    if (option) {
      choose(option);
      if (q?.type === 'many' && !q.urgent?.includes(option)) voice.repeat();
      return;
    }
    if (step === 'confirmEmergency') {
      const yes = [t('yes'), t('confirm')].some(
        (s) => s.toLowerCase() === text.toLowerCase(),
      );
      const no = t('no').toLowerCase() === text.toLowerCase();
      if (yes || (!yes && !no)) return choose('yes');
      return choose('no');
    }
    if (choices.length) return invalid();
    if (q) answer([text]);
    else field(text);
  }
  const textBox = (
    <input
      key={step}
      ref={input}
      aria-label={t(step)}
      autoComplete="off"
      spellCheck={false}
      inputMode={step === 'temp' ? 'decimal' : numeric ? 'numeric' : 'text'}
      value={usedVoice ? heard : value}
      onFocus={voice.stop}
      onChange={(e) =>
        update(numeric ? digits(e.target.value) : e.target.value)
      }
    />
  );
  const pad = step === 'year' && (
    <div className="keypad">
      {['1', '2', '3', '4', '5', '6', '7', '8', '9', 'clear', '0', 'erase'].map(
        (v) => (
          <button
            key={v}
            type="button"
            aria-label={v === 'erase' ? t(v) : undefined}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => {
              const previous = usedVoice ? heard : value;
              update(
                v === 'clear'
                  ? ''
                  : v === 'erase'
                    ? previous.slice(0, -1)
                    : previous + v,
              );
            }}
          >
            {v === 'clear' ? (
              t(v)
            ) : v === 'erase' ? (
              <Delete size={22} aria-hidden="true" />
            ) : (
              v
            )}
          </button>
        ),
      )}
    </div>
  );
  const range = ticket?.range;
  const header = (
    <header>
      <strong>
        <span className="brandMark" aria-hidden="true">
          <Plus size={22} />
        </span>
        {t('brand')}
      </strong>
      <span className="headerBadge">
        {t('badge')} · {t('demo')}
      </span>
      {!['start', 'language'].includes(step) && (
        <Dropdown
          label={t('language')}
          disabled={busy}
          value={lang}
          options={languages.map((l, i) => ({ value: l, label: names[i]! }))}
          onChange={(val) => {
            voice.stop();
            voice.accept();
            setLang(val as Lang);
          }}
        />
      )}
    </header>
  );
  return (
    <div className={'kiosk ' + (step === 'start' ? 'welcome' : '')} lang={lang}>
      {header}
      <main>
        {step === 'start' ? (
          <div className="hero">
            <div className="voiceOrb" aria-hidden="true">
              <Mic size={54} />
            </div>
            <p className="overline">{t('hospital')}</p>
            <h1>{t('welcome')}</h1>
            <p>{t('intro')}</p>
            <button
              type="button"
              className="primary start"
              onClick={() => move('language')}
            >
              {t('start')}
              <ArrowRight size={24} aria-hidden="true" />
            </button>
            <p className="languages">{names.join('  ·  ')}</p>
          </div>
        ) : (
          <section className="panel">
            {urgent && (
              <div className="danger" role="alert">
                <span className="dangerHeading">
                  <AlertTriangle size={20} aria-hidden="true" />
                  {t('alert')} {ticket?.tokenNumber}
                </span>
                <small>{t('rules')}</small>
              </div>
            )}
            <div className="assist">
              <button type="button" onClick={voice.touch}>
                <Mic size={18} aria-hidden="true" />
                {t(voice.mode)}{' '}
                {voice.listening && (
                  <span className="wave">
                    <AudioLines size={16} aria-hidden="true" />
                    {t('listen')}
                  </span>
                )}
              </button>
              <button
                type="button"
                aria-pressed={slow}
                onClick={() => setSlow((s) => !s)}
              >
                <Gauge size={18} aria-hidden="true" />
                {slow ? t('normalVoice') : t('slowVoice')}
              </button>
              {voice.mode !== 'touch' && (
                <button type="button" onClick={voice.touch}>
                  {t('touch')}
                </button>
              )}
            </div>
            {q && (
              <progress
                max={list.length}
                value={idx + 1}
                aria-label={t(step)}
              />
            )}
            <h1 aria-live="polite">{heading}</h1>
            {voice.unavailable && <p role="status">{t('noVoice')}</p>}
            {error && (
              <p role="alert">
                {t(error)}
                {error === 'badYear' && ` ${new Date().getFullYear()}`}
              </p>
            )}
            {step === 'tell' && tellError && (
              <p role="alert">{t(tellError)}</p>
            )}
            <fieldset disabled={busy}>
              {step === 'tell' ? (
                <div className="tellBox">
                  <button
                    type="button"
                    className={'bigMic ' + (voice.listening ? 'active' : '')}
                    onClick={() => voice.repeat()}
                  >
                    <Mic size={46} aria-hidden="true" />
                    <strong>
                      {voice.listening
                        ? t('listen')
                        : tellText
                          ? t('tellAgain')
                          : t('tellMic')}
                    </strong>
                  </button>
                  <p>{t('paused')}</p>
                  <textarea
                    aria-label={t('heardSoFar')}
                    placeholder={t('heardSoFar')}
                    value={tellText}
                    onChange={(e) => {
                      voice.stop();
                      setTellError('');
                      setTellText(e.target.value);
                    }}
                  />
                  <div className="actions">
                    <button
                      type="button"
                      className="primary"
                      onClick={submitTell}
                    >
                      {t('finished')}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        voice.stop();
                        move('problem');
                      }}
                    >
                      {t('useTouch')}
                    </button>
                  </div>
                </div>
              ) : usedVoice ? (
                <div className="heard">
                  {t('said')}: {voice.heard}
                  {textBox}
                  {pad}
                  <div className="actions">
                    <button className="primary" onClick={spoken}>
                      {t('correct')}
                    </button>
                    <button
                      onClick={() => {
                        fail('');
                        voice.retry();
                      }}
                    >
                      {t('retry')}
                    </button>
                  </div>
                </div>
              ) : (
                <>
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
                          <div className="actions">
                            <button
                              type="button"
                              onClick={() => window.print()}
                            >
                              <Printer size={20} aria-hidden="true" />
                              {t('print')}
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                downloadImage(
                                  card.qr,
                                  `medichain-id-${card.code}.png`,
                                )
                              }
                            >
                              <Download size={20} aria-hidden="true" />
                              {t('download')}
                            </button>
                          </div>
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
                    <div
                      className={'choices ' + (step === 'pain' ? 'scale' : '')}
                    >
                      {choices.map((v) => (
                        <button
                          key={v}
                          type="button"
                          aria-pressed={picked.includes(v)}
                          onClick={() => choose(v)}
                        >
                          {picked.includes(v) && (
                            <Check size={20} aria-hidden="true" />
                          )}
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
                  {step === 'problem' && (
                    <button
                      type="button"
                      className="wide"
                      onClick={() => move('tell')}
                    >
                      <Mic size={20} aria-hidden="true" />
                      {t('useTell')}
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
                      {textBox}
                      {pad}
                      <div className="actions">
                        {q?.type === 'text' &&
                          step !== 'describe' &&
                          step !== 'since' &&
                          step !== 'where' && (
                            <button
                              type="button"
                              onClick={() => choose('none')}
                            >
                              {t('none')}
                            </button>
                          )}
                        {step === 'temp' && (
                          <button
                            type="button"
                            onClick={() => choose('unknown')}
                          >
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
                        <button type="button" onClick={() => window.print()}>
                          <Printer size={20} aria-hidden="true" />
                          {t('print')}
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            downloadImage(
                              ticket.qrImage,
                              `medichain-ticket-${ticket.tokenNumber ?? 'op'}.png`,
                            )
                          }
                        >
                          <Download size={20} aria-hidden="true" />
                          {t('download')}
                        </button>
                        <button
                          type="button"
                          className="primary"
                          onClick={finish}
                        >
                          {t('finish')}
                        </button>
                      </div>
                    </>
                  )}
                </>
              )}
            </fieldset>
            {busy && (
              <p className="statusText" role="status">
                <Loader2 size={18} aria-hidden="true" />
              </p>
            )}
          </section>
        )}
        {help && (
          <p className="help" role="status">
            {t('assistance')}
          </p>
        )}
        {idle && (
          <button
            type="button"
            className="warning"
            role="alert"
            onClick={() => warning(false)}
          >
            {t('warning')}
          </button>
        )}
      </main>
      <footer>
        <button
          type="button"
          disabled={busy || step === 'start'}
          onClick={back}
        >
          <ArrowLeft size={20} aria-hidden="true" />
          {t('back')}
        </button>
        <button
          type="button"
          onClick={() => {
            if (step === 'start') {
              window.speechSynthesis?.speak(
                new SpeechSynthesisUtterance('Tap to start'),
              );
            } else voice.repeat();
          }}
        >
          <RotateCcw size={20} aria-hidden="true" />
          {t('repeatQuestion')}
        </button>
        <button type="button" onClick={() => showHelp(!help)}>
          <HelpCircle size={20} aria-hidden="true" />
          {t('help')}
        </button>
      </footer>
    </div>
  );
}
