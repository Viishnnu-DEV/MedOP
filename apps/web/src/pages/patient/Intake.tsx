import { useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  intakeQuestions,
  screeningQuestions,
  bodyAreas,
  type IntakeProgress,
} from '@medichain/shared';
import { api } from '../../api/client';
import { tr } from '../../i18n';
import translations from '../../i18n/intake.json';
import { useOnline } from '../../components/useOnline';
import { browserVoice, mockVoice, locale } from './voice';

const dictionary: Record<string, string[]> = translations;
const index = ['ta', 'hi', 'ml', 'te'].indexOf(document.documentElement.lang);
const t = (key: string) => dictionary[key]?.[index] ?? tr(key);
const warning = 'Please tell hospital staff now. Do not wait for your token.';
function MapChoice({
  value,
  set,
}: {
  value: string;
  set: (area: string) => void;
}) {
  return (
    <>
      <div className="anatomy">
        <svg
          width="184"
          height="265"
          viewBox="0 0 184 265"
          aria-hidden="true"
          fill="currentColor"
          opacity=".32"
        >
          <circle cx="92" cy="26" r="25" />
          <path d="M78 48h28v9l36 7 32 93-23 8-31-66 6 62-9 101H96l-4-90-4 90H67l-9-101 6-62-31 66-23-8 32-93 36-7Z" />
        </svg>
        {[
          [92, 26],
          [92, 82],
          [92, 136],
          [28, 125],
          [92, 210],
        ].map(([x, y], i) => {
          const area = bodyAreas[i]!;
          return (
            <button
              type="button"
              key={area}
              aria-label={`${i + 1} ${t(area)}`}
              aria-pressed={area === value}
              onClick={() => set(area)}
              style={{ left: x, top: y }}
            >
              {i + 1}
            </button>
          );
        })}
      </div>
      <div className="choices">
        {bodyAreas.map((area, i) => (
          <button
            type="button"
            className="secondary"
            key={area}
            aria-pressed={area === value}
            onClick={() => set(area)}
          >
            {i < 5 ? `${i + 1} · ` : ''}
            {t(area)}
          </button>
        ))}
      </div>
    </>
  );
}
function TextChoice({
  value,
  set,
}: {
  value: string;
  set: (s: string) => void;
}) {
  const [listening, listen] = useState(false);
  const [failed, fail] = useState(false);
  const stop = useRef<() => void>();
  useEffect(() => () => stop.current?.(), []);
  return (
    <>
      <label>
        {t('Type your answer')}
        <textarea
          autoComplete="off"
          spellCheck={false}
          rows={4}
          value={value}
          maxLength={400}
          onChange={(e) => set(e.target.value)}
        />
      </label>
      <div className="choices">
        {browserVoice && (
          <button
            className="secondary"
            type="button"
            onClick={() => {
              if (listening) {
                stop.current?.();
                listen(false);
                return;
              }
              listen(true);
              fail(false);
              const error = () => {
                listen(false);
                fail(true);
              };
              try {
                stop.current = browserVoice?.(set, () => listen(false), error);
              } catch {
                error();
              }
            }}
          >
            {t(listening ? 'Stop' : 'Speak')}
          </button>
        )}
        <button
          className="secondary"
          type="button"
          disabled={listening}
          onClick={() =>
            mockVoice(
              set,
              () => {},
              () => {},
            )
          }
        >
          {t('Sample text')}
        </button>
      </div>
      {failed && <p role="status">{t('Type your answer')}</p>}
    </>
  );
}
function Question({
  path,
  step,
  signal,
}: {
  path: string;
  step: number;
  signal: () => void;
}) {
  const [value, set] = useState('');
  const client = useQueryClient();
  const heading = useRef<HTMLHeadingElement>(null);
  const online = useOnline();
  const question = t(intakeQuestions[step]!);
  const position = step - screeningQuestions.length;
  const save = useMutation({
    networkMode: 'always',
    mutationFn: (answer: boolean | string | number) =>
      api<IntakeProgress>(path, 'POST', { step, value: answer }),
    onSuccess: async (result) => {
      await client.cancelQueries({ queryKey: [path] });
      client.setQueryData([path], result);
    },
  });
  useEffect(() => {
    heading.current?.focus();
    return () => window.speechSynthesis?.cancel();
  }, []);
  return (
    <>
      <h1 tabIndex={-1} ref={heading}>
        {question}
      </h1>
      <p>{t('Voice may leave your device. Use fictional data only.')}</p>
      {window.speechSynthesis && (
        <button
          type="button"
          className="secondary"
          onClick={() => {
            const utterance = new SpeechSynthesisUtterance(question);
            utterance.lang = locale;
            window.speechSynthesis.cancel();
            window.speechSynthesis.speak(utterance);
          }}
        >
          ▷ {t('Read aloud')}
        </button>
      )}
      <fieldset
        disabled={save.isPending || !online}
        style={{ border: 0, padding: 0, minWidth: 0, margin: '1rem 0' }}
      >
        {position < 0 ? (
          <div className="choices">
            <button
              onClick={() => {
                signal();
                save.mutate(true);
              }}
            >
              {t('Yes')}
            </button>
            <button className="secondary" onClick={() => save.mutate(false)}>
              {t('No')}
            </button>
          </div>
        ) : (
          <>
            {position === 0 ? (
              <MapChoice value={value} set={set} />
            ) : position === 1 ? (
              <>
                <p>{t('0 = no pain · 10 = worst pain')}</p>
                <div className="choices faces">
                  {Array.from({ length: 11 }, (_, n) => (
                    <button
                      className="secondary"
                      key={n}
                      aria-pressed={value === String(n)}
                      onClick={() => set(String(n))}
                    >
                      <svg
                        aria-hidden="true"
                        width="30"
                        height="30"
                        viewBox="0 0 32 32"
                        stroke="currentColor"
                        strokeWidth="2"
                        fill="none"
                      >
                        <circle cx="16" cy="16" r="14" />
                        <path
                          d={`M9 12h3m8 0h3M9 21Q16 ${28 - n * 1.5} 23 21`}
                        />
                      </svg>
                      {n}
                    </button>
                  ))}
                </div>
              </>
            ) : (
              <TextChoice value={value} set={set} />
            )}
            <button
              disabled={!value.trim()}
              onClick={() =>
                save.mutate(position === 1 ? Number(value) : value)
              }
            >
              {t('Save and continue')}
            </button>
          </>
        )}
      </fieldset>
      {save.isPending && <p role="status">…</p>}
      {save.error && (
        <p role="alert">{t('Not saved. Retry or tell staff directly.')}</p>
      )}
    </>
  );
}
export function Intake() {
  const { id } = useParams();
  const online = useOnline();
  const [urgent, signal] = useState(false);
  const path = `/intake/visits/${id}`;
  const { data, error, isPending, refetch } = useQuery({
    queryKey: [path],
    queryFn: () => api<IntakeProgress>(path),
    retry: false,
    gcTime: 0,
    refetchInterval: 10000,
  });
  return (
    <section className="intake">
      <Link to={`/tokens/${id}`}>← {t('Back to token')}</Link>
      <p>{t('Demo rules, not clinically approved')}</p>
      {(urgent || data?.warning) && (
        <div role="alert" className="urgent">
          <strong>⚠ {t(warning)}</strong>
        </div>
      )}
      {!online ? (
        <p role="alert">{t('Reconnect to continue.')}</p>
      ) : error ? (
        <div role="alert">
          <p>
            {t(
              'Allow Visit questionnaire and Care team access for this profile.',
            )}
          </p>
          <Link to="/permissions">{tr('Manage permissions')}</Link>{' '}
          <button onClick={() => void refetch()}>{tr('Retry')}</button>
        </div>
      ) : isPending ? (
        <p role="status">{tr('Loading')}…</p>
      ) : (
        <>
          <p className="section-kicker">
            {data.tokenNumber} · {t('Patient Reported')} · {t('Unverified')} · {data.step}/
            {intakeQuestions.length}
          </p>
          <progress
            aria-label={tr('Visit questionnaire')}
            value={data.step}
            max={intakeQuestions.length}
          />
          {data.step < intakeQuestions.length ? (
            <Question
              key={`${path}/${data.step}`}
              step={data.step}
              path={path}
              signal={() => signal(true)}
            />
          ) : (
            <h1 role="status">✓ {t('Answers saved')}</h1>
          )}
        </>
      )}
    </section>
  );
}
