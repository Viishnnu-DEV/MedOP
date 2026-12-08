import type { FormEvent } from 'react';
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
}: {
  name: string;
  label: string;
  type?: string;
  required?: boolean;
}) {
  return (
    <label>
      {label}
      <input name={name} type={type} required={required} />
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
    <p className="error" role="alert">
      {error.message}
    </p>
  ) : pending ? (
    <p role="status">Loading…</p>
  ) : null;
}
export const qrNote =
  'A QR code identifies a token, not a person. Verify identity per hospital procedure.';
