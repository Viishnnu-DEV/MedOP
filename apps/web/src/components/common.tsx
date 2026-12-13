import { tr } from '../i18n';
import { Skeleton, EmptyState, Input } from './ui';
import { useId, useState, type FormEvent } from 'react';
export function values(e: FormEvent<HTMLFormElement>) {
  e.preventDefault();
  return Object.fromEntries(new FormData(e.currentTarget)) as Record<
    string,
    string
  >;
}
export function Field({
  name,
  label,
  type = 'text',
  required = true,
  minLength,
  maxLength,
  autoComplete,
}: {
  name: string;
  label: string;
  type?: string;
  required?: boolean;
  minLength?: number;
  maxLength?: number;
  autoComplete?: string;
}) {
  const id = useId();
  const [visible, setVisible] = useState(false);
  const password = type === 'password';
  if (password)
    return (
      <div className="password-field">
        <label htmlFor={id}>{tr(label)}</label>
        <div className="password-control">
          <input
            id={id}
            name={name}
            type={visible ? 'text' : 'password'}
            required={required}
            minLength={minLength}
            maxLength={maxLength}
            autoComplete={autoComplete}
          />
          <button
            className="password-eye"
            type="button"
            aria-controls={id}
            aria-label={visible ? 'Hide password' : 'Show password'}
            title={visible ? 'Hide password' : 'Show password'}
            onClick={() => setVisible((v) => !v)}
          >
            <svg
              width="21"
              height="21"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.7"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z" />
              <circle cx="12" cy="12" r="2.7" />
              {visible && <path d="m3 3 18 18" />}
            </svg>
          </button>
        </div>
      </div>
    );
  return (
    <label>
      {tr(label)}
      <Input
        name={name}
        type={type}
        required={required}
        minLength={minLength}
        maxLength={maxLength}
        autoComplete={autoComplete}
      />
    </label>
  );
}
export function Info({
  pending,
  error,
}: {
  pending?: boolean;
  error?: Error | null;
}) {
  return error ? (
    <div className="error" role="alert">
      <EmptyState kind="error">{error.message}</EmptyState>
    </div>
  ) : pending ? (
    <Skeleton />
  ) : null;
}
export const qrNote =
  'A QR code identifies a token, not a person. Verify identity per hospital procedure.';
