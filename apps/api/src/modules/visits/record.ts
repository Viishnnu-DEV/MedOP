import { z } from 'zod';
import {
  ayushLabels,
  ayushSystems,
  vitalFields,
  type VisitItem,
  type VisitView,
} from '@medichain/shared';
import type { IntakeAnswer, VisitEntry } from '@prisma/client';
import { openEnvelope, readAnswer } from '../intake/service';
import { conflict } from '../tokens/service';

const text = z.string().trim().min(1).max(500);
const vitals = z
  .object(
    Object.fromEntries(
      vitalFields.map(([key, , , low, high, step]) => [
        key,
        z.number().min(low).max(high).multipleOf(step).optional(),
      ]),
    ),
  )
  .strict()
  .refine(
    (v) =>
      Object.keys(v).length > 0 &&
      ((v.systolic === undefined && v.diastolic === undefined) ||
        (v.systolic !== undefined &&
          v.diastolic !== undefined &&
          v.systolic > v.diastolic)),
  );
const revision = z.number().int().nonnegative();
export const patientAction = z.discriminatedUnion('kind', [
  z
    .object({
      kind: z.literal('ayush'),
      revision,
      system: z.enum(ayushSystems),
      practices: text.max(240),
      products: text.max(240),
      duration: text.max(80),
    })
    .strict(),
  z
    .object({ kind: z.literal('sandbox'), revision, linked: z.boolean() })
    .strict(),
]);
export const operation = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('vitals'), revision, values: vitals }).strict(),
  z.object({ kind: z.literal('move'), revision, reason: text.min(3) }).strict(),
  z
    .object({ kind: z.literal('verify'), revision, key: text, value: text })
    .strict(),
  z
    .object({
      kind: z.literal('notes'),
      revision,
      assessment: text,
      followUp: text,
    })
    .strict(),
]);
export type Operation = z.infer<typeof operation>;
// The staff request schema never accepts patient actions.
export const guestProfile = z
  .object({
    kind: z.literal('guest'),
    name: text.max(80),
    age: z.number().int().min(0).max(120),
  })
  .strict();
const stored = z.object({
  op: z.union([operation, patientAction, guestProfile]),
});
const labels = [
  'Chest pain',
  'Face drooping',
  'Arm weakness',
  'Speech difficulty',
  'Severe breathlessness',
  'Body area',
  'Pain / 10',
  'Chief complaint',
  'History',
  'Medicines',
  'Allergies',
];
export function validateReview(
  items: VisitItem[],
  op: Extract<Operation, { kind: 'verify' }>,
) {
  const item = items.find((i) => i.key === op.key);
  if (!item) throw conflict();
  if (item.key === 'ayush-system') z.enum(ayushSystems).parse(op.value);
  const vital = vitalFields.find(([key]) => key === op.key);
  if (vital) {
    const value = z
      .number()
      .min(vital[3])
      .max(vital[4])
      .multipleOf(vital[5])
      .parse(Number(op.value));
    const paired = items.find(
      (i) => i.key === (item.key === 'systolic' ? 'diastolic' : 'systolic'),
    );
    if (
      paired &&
      ((item.key === 'systolic' && value <= Number(paired.value)) ||
        (item.key === 'diastolic' && value >= Number(paired.value)))
    )
      throw conflict();
    op.value = String(value);
  }
  if (item.key === 'answer-6')
    op.value = String(z.number().int().min(0).max(10).parse(Number(op.value)));
}

export function record(
  answers: (IntakeAnswer & { acknowledgement: { createdAt: Date } | null })[],
  entries: VisitEntry[],
  doctor: boolean,
) {
  const items = new Map<string, VisitItem>();
  const history: VisitView['history'] = [];
  let notes: Pick<VisitView, 'assessment' | 'followUp'> = {};
  let sandbox = false;
  let profile: { name: string; age: number } | undefined;
  if (doctor)
    for (const answer of answers) {
      const data = readAnswer(answer);
      const label =
        data.question === 'How long?'
          ? 'Duration'
          : (labels[answer.step] ?? data.question);
      const value =
        typeof data.value === 'boolean'
          ? data.value
            ? 'Yes'
            : 'No'
          : String(data.value);
      const key = `answer-${answer.step}`;
      items.set(key, {
        key,
        label,
        value,
        original: value,
        unit: '',
        source: 'Patient Reported',
        flagged: !!data.rule,
        acknowledged: !!answer.acknowledgement,
      });
      history.push({
        at: answer.createdAt.toISOString(),
        action: 'Patient Reported',
        detail: label,
      });
      if (answer.acknowledgement)
        history.push({
          at: answer.acknowledgement.createdAt.toISOString(),
          action: 'Acknowledged',
          detail: label,
        });
    }
  for (const entry of entries) {
    const { op } = stored.parse(
      openEnvelope({ ...entry, step: entry.revision }, 'visit'),
    );
    const at = entry.createdAt.toISOString();
    if (op.kind === 'move')
      history.push({ at, action: 'Queue escalation', detail: op.reason });
    if (op.kind === 'vitals') {
      const details: string[] = [];
      for (const [key, label, unit] of vitalFields) {
        if (op.values[key] === undefined) continue;
        const value = String(op.values[key]);
        items.set(key, {
          key,
          label,
          value,
          unit,
          source: 'Hospital Record',
          original: value,
          flagged: false,
          acknowledged: false,
        });
        details.push(`${label}: ${value} ${unit}`);
      }
      history.push({
        at,
        action: 'Hospital Record',
        detail: details.join(' · '),
      });
    }
    if (!doctor) continue;
    if (op.kind === 'guest') profile = { name: op.name, age: op.age };
    if (op.kind === 'sandbox') sandbox = op.linked;
    if (op.kind === 'ayush') {
      for (const field of Object.keys(
        ayushLabels,
      ) as (keyof typeof ayushLabels)[]) {
        const key = `ayush-${field}`,
          value = op[field];
        items.set(key, {
          key,
          label: ayushLabels[field],
          value,
          original: value,
          source: 'Patient Reported',
          unit: '',
          flagged: false,
          acknowledged: false,
        });
      }
      history.push({
        at,
        action: 'Patient Reported',
        detail: `AYUSH · ${op.system}`,
      });
    }
    if (op.kind === 'verify') {
      const item = items.get(op.key);
      if (!item) throw conflict();
      item.value = op.value;
      item.source = 'Doctor Verified';
      history.push({
        at,
        action: item.source,
        detail: `${item.label}: ${op.value} ${item.unit}`,
      });
    }
    if (op.kind === 'notes') {
      notes = { assessment: op.assessment, followUp: op.followUp };
      history.push({
        at,
        action: 'Doctor Verified',
        detail: `Assessment: ${op.assessment} · Follow-up: ${op.followUp}`,
      });
    }
  }
  return {
    profile,
    sandbox,
    items: [...items.values()],
    history: history.sort((a, b) => b.at.localeCompare(a.at)),
    ...notes,
  };
}
