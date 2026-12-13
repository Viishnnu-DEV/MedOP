import { tr } from '../i18n';
import type { ReactNode } from 'react';

const paths = {
  links:
    'M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1.4 1.4M14 10a4 4 0 0 0-5.7 0l-3 3A4 4 0 0 0 11 19l1.4-1.4',
  ticket: 'M3 6h18v4a2 2 0 0 0 0 4v4H3v-4a2 2 0 0 0 0-4V6Zm12 1v2m0 2v2m0 2v2',
  queue: 'M3 12h4l3-7 4 14 3-7h4',
  shield:
    'M12 3 4 6v6c0 4 3.6 7.2 8 9 4.4-1.8 8-5 8-9V6l-8-3Zm-4 9 2.5 2.5L16 9',
  sliders: 'M3 7h8m4 0h6M3 17h3m4 0h11M11 4v6m-5 4v6',
  user: 'M16 8a4 4 0 1 1-8 0 4 4 0 0 1 8 0ZM4 21v-2c0-3 3-5 8-5s8 2 8 5v2',
  desk: 'M3 4h18v13H3zM8 21h8m-4-4v4',
  arrow: 'M5 12h14m-6-6 6 6-6 6',
};
export type IconName = keyof typeof paths;
export function Icon({ name }: { name: IconName }) {
  return (
    <svg
      aria-hidden="true"
      width="20"
      height="20"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d={paths[name]} />
    </svg>
  );
}
export function DeskTitle({
  label,
  title,
  detail,
  icon,
}: {
  label: string;
  title: string;
  detail: string;
  icon: IconName;
}) {
  return (
    <div className="desk-title">
      <div>
        <p className="eyebrow">{label}</p>
        <h1>{tr(title)}</h1>
        <p>{detail}</p>
      </div>
      <span className="title-icon">
        <Icon name={icon} />
      </span>
    </div>
  );
}
export function Segments<T extends string>({
  label,
  items,
  value,
  onChange,
}: {
  label: string;
  items: readonly T[];
  value: T;
  onChange: (item: T) => void;
}) {
  return (
    <div className="segments" role="group" aria-label={label}>
      {items.map((item) => (
        <button
          key={item}
          type="button"
          aria-pressed={item === value}
          onClick={() => onChange(item)}
        >
          {item}
        </button>
      ))}
    </div>
  );
}
export function Metric({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div className="metric">
      <span>{label}</span>
      <strong key={String(value)}>{value}</strong>
    </div>
  );
}
