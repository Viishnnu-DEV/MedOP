import config from './questions.json';
export const languages = ['en', 'ta', 'ml', 'hi'] as const;
export type Lang = (typeof languages)[number];
export type Answers = Record<string, string[]>;
export type Question = {
  id: string;
  type: string;
  options?: string[];
  urgent?: string[];
  for?: string[];
  unless?: string;
};
export const labels: Record<string, string[]> = config.labels;
export const questions: Question[] = config.questions;
export const label = (id: string, lang: Lang = 'en') =>
  labels[id]?.[languages.indexOf(lang)] ?? id;
export function plan(a: Answers) {
  const picked = a.problem ?? [];
  const result: Question[] = [];
  for (const q of questions) {
    if (
      q.for &&
      !q.for.some(
        (key) => picked.includes(key) || (a.coughSigns ?? []).includes(key),
      )
    )
      continue;
    if (q.unless && result.some((v) => v.id === q.unless)) continue;
    const known = [...picked, ...(a.danger ?? [])].filter((v) => v !== 'none');
    const options = q.options?.filter(
      (v) =>
        q.id === 'problem' ||
        (q.id === 'danger' && !picked.includes(v)) ||
        (q.id !== 'danger' &&
          !known.includes(v) &&
          !(v === 'passed' && known.includes('faint')) &&
          !(v === 'bleeding' && known.includes('heavy')) &&
          !(v === 'breath' && known.includes('hard'))),
    );
    if (options?.length === 1 && options[0] === 'none') continue;
    result.push({ ...q, options });
  }
  return result;
}
export function warnings(a: Answers) {
  return plan(a).flatMap(
    (q) =>
      q.urgent
        ?.filter((v) => a[q.id]?.includes(v))
        .map((v) => ({ field: q.id, value: v })) ?? [],
  );
}
export type Line = {
  key: string;
  question: string;
  original: string;
  english: string;
  translated: boolean;
  untranslated?: boolean;
};
export type Alert = { field: string; value: string; at: string; ack?: string };
export type Chart = {
  name: string;
  age: number;
  code: string;
  lang: Lang;
  lines: Line[];
  alerts: Alert[];
  notes: string;
  version: number;
  entryId?: string;
  date?: string;
  sealed?: boolean;
  submitted: boolean;
};
