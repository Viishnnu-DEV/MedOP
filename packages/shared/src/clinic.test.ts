import { it, expect } from 'vitest';
import { plan, warnings, questions, labels } from './clinic';
it('keeps danger choices stable and omits repeated questions', () => {
  const a = { problem: ['fever', 'cough', 'chest'], danger: ['heavy'] };
  const list = plan(a);
  expect(list.filter((q) => q.id === 'days')).toHaveLength(1);
  expect(list.find((q) => q.id === 'danger')?.options).not.toContain('chest');
  expect(list.find((q) => q.id === 'danger')?.options).toContain('heavy');
  expect(warnings(a).map((w) => w.value)).toEqual(['chest', 'heavy']);
  for (const q of questions)
    for (const key of [q.id, ...(q.options ?? [])])
      expect(labels[key]).toHaveLength(4);
});
it('matches only explicit fixed answers', () => {
  expect(
    plan({ problem: ['fever'], danger: ['none'] }).find(
      (q) => q.id === 'feverSigns',
    )?.options,
  ).toContain('none');
  for (const q of questions)
    for (const option of q.urgent ?? []) {
      const a = { problem: [q.for?.[0] ?? 'other'], [q.id]: [option] };
      expect(warnings(a)).toContainEqual({ field: q.id, value: option });
    }
  expect(
    warnings({ problem: ['other'], pain: ['10'], describe: ['chest pain'] }),
  ).toEqual([]);
});
