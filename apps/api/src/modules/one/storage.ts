import { createHmac, randomBytes, randomUUID } from 'node:crypto';
import { id } from 'ethers';
import type {
  HospitalCard,
  KioskDraft,
  Prisma,
  VisitEntry,
} from '@prisma/client';
import {
  label,
  plan,
  type Answers,
  type Chart,
  type Lang,
} from '@medichain/shared';
import { openEnvelope, seal } from '../intake/service';
export const hospitalId = '2e75f533-4188-4adb-b956-5bc2ac94024a';
export type Person = {
  name: string;
  age: number;
  year: number;
  gender: string;
  mobile: string;
};
export function makeCard(person: Person) {
  const row = {
    hospitalId,
    id: randomUUID(),
    createdAt: new Date(),
    code: randomBytes(12).toString('hex').toUpperCase(),
  };
  const lookup = createHmac('sha256', process.env.CONSENT_KEY!)
    .update(JSON.stringify(['card', hospitalId, person.mobile, person.year]))
    .digest('hex');
  return {
    ...row,
    lookup,
    envelope: seal(
      { ...row, tokenId: hospitalId, step: 0 },
      'hospital-card',
      person,
    ),
  };
}
export const identity = (row: HospitalCard) =>
  openEnvelope(
    { ...row, tokenId: row.hospitalId, step: 0 },
    'hospital-card',
  ) as Person;
export type State = {
  share?: boolean;
  submitted: boolean;
  lang: Lang;
  answers: Answers;
  alerts: Chart['alerts'];
  translations: Record<string, string>;
};
type Meta = Pick<KioskDraft, 'id' | 'cardId' | 'createdAt' | 'revision'>;
const context = (d: Meta) => ({ ...d, tokenId: d.cardId, step: d.revision });
export const encrypt = (d: Meta, state: State) =>
  seal(context(d), 'kiosk-draft', state);
export const decrypt = (d: KioskDraft) =>
  openEnvelope({ ...context(d), envelope: d.envelope }, 'kiosk-draft') as State;
export function reported(d: KioskDraft & { card: HospitalCard }): Chart {
  const { name, age } = identity(d.card);
  const { lang, answers, alerts, submitted, translations } = decrypt(d);
  const lines = plan(answers).flatMap((q) => {
    const values = answers[q.id];
    if (!values) return [];
    const free = q.type === 'text' && values[0] !== 'none';
    const original = free
      ? values[0]!
      : values.map((v) => label(v, lang)).join(', ');
    const translated = free && !!translations[q.id];
    return [
      {
        key: q.id,
        question: label(q.id),
        original,
        english: free
          ? (translations[q.id] ?? original)
          : values.map((v) => label(v)).join(', '),
        translated,
        untranslated: free && lang !== 'en' && !translated,
      },
    ];
  });
  return {
    name,
    age,
    code: d.card.code,
    lang,
    lines,
    alerts,
    submitted,
    notes: '',
    version: 0,
  };
}
export const chartHash = (salt: string, envelope: string) =>
  id(JSON.stringify(['ONE-1', salt, envelope]));
export async function saveChart(
  tx: Prisma.TransactionClient,
  tokenId: string,
  cardId: string,
  actorId: string,
  chart: Chart,
  createdAt = new Date(),
) {
  const revision = 1 + (await tx.visitEntry.count({ where: { tokenId } }));
  const meta = { id: randomUUID(), tokenId, createdAt, revision };
  const aad = { ...meta, step: revision };
  const salt = randomBytes(32).toString('hex');
  const version = chart.version + 1;
  const envelope = seal(aad, 'verified-chart', {
    actorId,
    cardId,
    chart: {
      ...chart,
      version,
      date: createdAt.toISOString(),
      entryId: meta.id,
      sealed: false,
    },
  });
  await tx.visitEntry.create({
    data: {
      ...meta,
      envelope,
      verifiedRecord: { create: { cardId, version } },
      signature: {
        create: {
          eventHash: chartHash(salt, envelope),
          envelope: seal(aad, 'form-salt', { salt }),
        },
      },
    },
  });
}
export function readChart(entry: VisitEntry) {
  return (
    openEnvelope({ ...entry, step: entry.revision }, 'verified-chart') as {
      chart: Chart;
    }
  ).chart;
}
