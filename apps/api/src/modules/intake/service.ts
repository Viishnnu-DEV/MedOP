import {
  createCipheriv,
  createDecipheriv,
  hkdfSync,
  randomBytes,
} from 'node:crypto';
import type { IntakeAnswer } from '@prisma/client';
import {
  bodyAreas,
  intakeQuestions,
  screeningQuestions,
} from '@medichain/shared';
import { z } from 'zod';
import { HttpError } from '../../middleware/http';

// The order and interpretation of the five structured questions are frozen in v1.
// Never infer a match from free text, voice or a body-map selection.
export const rulesV1 = [
  'CHEST',
  'FAST_FACE',
  'FAST_ARM',
  'FAST_SPEECH',
  'BREATH',
] as const;
export const input = z
  .object({
    step: z
      .number()
      .int()
      .min(0)
      .max(intakeQuestions.length - 1),
    value: z.union([
      z.boolean(),
      z.number(),
      z.string().trim().min(1).max(400),
    ]),
  })
  .strict();
export function evaluate({ step, value }: z.infer<typeof input>) {
  const index = step - screeningQuestions.length;
  if (index < 0) z.boolean().parse(value);
  else if (index === 0) z.enum(bodyAreas).parse(value);
  else if (index === 1) z.number().int().min(0).max(10).parse(value);
  else z.string().parse(value);
  return {
    version: 1,
    source: 'Patient Reported',
    verified: false,
    question: intakeQuestions[step],
    value,
    rule: index < 0 && value === true ? rulesV1[step] : null,
  };
}
function key() {
  const secret = process.env.CONSENT_KEY;
  if (!secret || !/^[\da-f]{64}$/i.test(secret))
    throw new HttpError(503, 'KEY_UNAVAILABLE', 'Private storage unavailable.');
  return Buffer.from(
    hkdfSync(
      'sha256',
      Buffer.from(secret, 'hex'),
      'MediChain OP',
      'intake-v1',
      32,
    ),
  );
}
type Context = Pick<IntakeAnswer, 'id' | 'tokenId' | 'step' | 'createdAt'>;
function aad(row: Context, kind: string) {
  return Buffer.from(
    JSON.stringify([
      kind,
      row.id,
      row.tokenId,
      row.step,
      row.createdAt.toISOString(),
    ]),
  );
}
type EnvelopeKind =
  | 'hospital-card'
  | 'kiosk-draft'
  | 'verified-chart'
  | 'form-salt'
  | 'signature'
  | 'answer'
  | 'ack'
  | 'visit'
  | 'file'
  | 'file-meta'
  | 'extraction'
  | 'document-review';
export function seal(row: Context, kind: EnvelopeKind, payload: object) {
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', key(), iv);
  cipher.setAAD(aad(row, kind));
  const bytes = Buffer.concat([
    cipher.update(JSON.stringify(payload)),
    cipher.final(),
  ]);
  return Buffer.concat([iv, cipher.getAuthTag(), bytes]).toString('base64');
}
export function openEnvelope(
  row: Context & { envelope: string },
  kind: EnvelopeKind,
): unknown {
  const data = Buffer.from(row.envelope, 'base64');
  const cipher = createDecipheriv('aes-256-gcm', key(), data.subarray(0, 12));
  cipher.setAAD(aad(row, kind));
  cipher.setAuthTag(data.subarray(12, 28));
  const bytes = Buffer.concat([
    cipher.update(data.subarray(28)),
    cipher.final(),
  ]);
  return JSON.parse(bytes.toString());
}
export function readAnswer(row: IntakeAnswer) {
  return z
    .object({
      version: z.literal(1),
      question: z.string(),
      value: z.union([z.string(), z.boolean(), z.number()]),
      rule: z.enum(rulesV1).nullable(),
    })
    .parse(openEnvelope(row, 'answer'));
}
export function timing(raised: Date, ack: Date | null, now = Date.now()) {
  const elapsed = Math.max(0, (ack?.getTime() ?? now) - raised.getTime());
  return {
    seconds: Math.floor(elapsed / 1000),
    reminders: ack ? 0 : Math.floor(elapsed / 90000),
  };
}
