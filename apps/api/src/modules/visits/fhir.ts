import { randomUUID } from 'node:crypto';
import { intakeQuestions, type VisitExchange } from '@medichain/shared';

const measurements: Record<string, [string, string]> = {
  systolic: ['8480-6', 'mm[Hg]'],
  diastolic: ['8462-4', 'mm[Hg]'],
  pulse: ['8867-4', '/min'],
  oxygen: ['59408-5', '%'],
  temperature: ['8310-5', 'Cel'],
  respiration: ['9279-1', '/min'],
  glucose: ['2339-0', 'mg/dL'],
};
const coding = (system: string, code: string) => ({ system, code });
const tag = (source: string) => ({
  tag: [
    {
      system: 'https://demo.invalid/source',
      code: source.replaceAll(' ', '-'),
      display: source,
    },
  ],
});

// Self-contained R4 collection. New resource IDs on every download, no DB identifiers.
export function bundle(view: VisitExchange, date: Date) {
  const entry: { fullUrl: string; resource: Record<string, unknown> }[] = [];
  function add(resourceType: string, fields: object) {
    const id = randomUUID(),
      fullUrl = `urn:uuid:${id}`;
    entry.push({ fullUrl, resource: { resourceType, id, ...fields } });
    return { reference: fullUrl };
  }
  const subject = add('Patient', {
    ...(view.abha
      ? {
          identifier: [
            { system: 'https://demo.invalid/abha-sandbox', value: view.abha },
          ],
        }
      : {}),
  });
  const encounter = add('Encounter', {
    subject,
    status:
      view.status === 'COMPLETED'
        ? 'finished'
        : view.status === 'IN_CONSULTATION'
          ? 'in-progress'
          : 'planned',
    class: coding('http://terminology.hl7.org/CodeSystem/v3-ActCode', 'AMB'),
    period: { start: date.toISOString().slice(0, 10) },
  });
  const reported = view.items.filter((i) => !i.unit);
  if (reported.length)
    add('QuestionnaireResponse', {
      subject,
      encounter,
      meta: tag('Patient Reported'),
      status:
        reported.filter((i) => i.key.startsWith('answer-')).length ===
        intakeQuestions.length
          ? 'completed'
          : 'in-progress',
      item: reported.map((i) => ({
        linkId: i.key,
        text: i.label,
        answer: [{ valueString: i.original }],
      })),
    });
  for (const item of view.items) {
    const m = measurements[item.key];
    if (!m && item.source !== 'Doctor Verified') continue;
    add('Observation', {
      subject,
      encounter,
      meta: tag(item.source),
      status: item.source === 'Doctor Verified' ? 'final' : 'preliminary',
      code: {
        text: item.label,
        ...(m ? { coding: [coding('http://loinc.org', m[0])] } : {}),
      },
      ...(m
        ? {
            valueQuantity: {
              value: Number(item.value),
              unit: item.unit,
              system: 'http://unitsofmeasure.org',
              code: m[1],
            },
          }
        : { valueString: item.value }),
    });
  }
  if (view.assessment && view.followUp)
    add('ClinicalImpression', {
      subject,
      encounter,
      status: 'completed',
      meta: tag('Doctor Verified'),
      summary: view.assessment,
      note: [{ text: view.followUp }],
    });
  return {
    resourceType: 'Bundle',
    id: randomUUID(),
    type: 'collection',
    timestamp: new Date().toISOString(),
    meta: {
      tag: [
        {
          system: 'https://demo.invalid/environment',
          code: 'synthetic',
          display: 'Demo data',
        },
      ],
    },
    entry,
  };
}
