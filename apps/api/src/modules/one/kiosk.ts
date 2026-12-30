import { randomUUID } from 'node:crypto';
import argon2 from 'argon2';
import { Router } from 'express';
import QRCode from 'qrcode';
import { z } from 'zod';
import type { Prisma, OpToken } from '@prisma/client';
import {
  basics,
  detectEmergency,
  languages,
  plan,
  warnings,
  validName,
  type Answers,
} from '@medichain/shared';
import { db } from '../../db';
import { validate, HttpError } from '../../middleware/http';
import { qrHash, reference, qrCard } from '../../lib/qr';
import { limit } from '../auth/router';
import { missing } from '../hospitals/router';
import { issue, conflict, summary, today } from '../tokens/service';
import { position } from '../queue/position';
import { publish, refreshCare } from '../../realtime/events';
import {
  decrypt,
  encrypt,
  makeCard,
  hospitalId,
  identity,
  readChart,
  type State,
} from './storage';
import { translate } from './speech';
export const kiosk = Router();
const year = z
  .number()
  .int()
  .min(1900)
  .refine((n) => n <= new Date().getFullYear());
const cardInput = z.union([
  z
    .object({
      code: z
        .string()
        .trim()
        .toUpperCase()
        .regex(/^[A-F0-9]{24}$/),
      year,
    })
    .strict(),
  z
    .object({
      name: z.string().trim().refine(validName),
      age: z.number().int().optional(),
      year,
      gender: z.enum(['male', 'female', 'other', 'private']),
      mobile: z.string().regex(/^\d{10}$/),
    })
    .strict(),
]);
const identify = z
  .object({ person: cardInput, lang: z.enum(languages) })
  .strict();
kiosk.post('/card', limit(10), validate(identify), async (_req, res) => {
  const { person, lang } = identify.parse(res.locals.input.body);
  const fresh = !('code' in person);
  let card;
  if ('code' in person) {
    card = await db.hospitalCard.findFirst({
      where: { hospitalId, code: person.code },
    });
    if (!card || identity(card).year !== person.year) throw missing();
  } else {
    card = await db.hospitalCard.create({
      data: makeCard({
        ...person,
        age: new Date().getFullYear() - person.year,
      }),
    });
  }
  const last = await db.verifiedRecord.findFirst({
    where: { cardId: card.id },
    orderBy: { entry: { createdAt: 'desc' } },
    select: { entryId: true, entry: { select: { createdAt: true } } },
  });
  const key = reference();
  const row = {
    id: randomUUID(),
    cardId: card.id,
    createdAt: new Date(),
    revision: 0,
    session: qrHash(key),
    expiresAt: new Date(Date.now() + 86400000),
  };
  await db.kioskDraft.create({
    data: {
      ...row,
      envelope: encrypt(row, {
        lang,
        previous: last?.entryId,
        answers: {},
        submitted: false,
        alerts: [],
        translations: {},
      }),
    },
  });
  res.json({
    key,
    code: card.code,
    name: identity(card).name,
    last: last?.entry.createdAt.toISOString().slice(0, 10),
    qr: fresh ? await QRCode.toDataURL(card.code, { width: 300 }) : undefined,
  });
});
const key = z.string().regex(/^[\w-]{43}$/);
kiosk.post('/end', validate(z.object({ key }).strict()), async (_req, res) => {
  await db.kioskDraft.updateMany({
    where: { session: qrHash(res.locals.input.body.key) },
    data: { session: null },
  });
  res.sendStatus(204);
});
const input = z
  .object({
    key,
    share: z.boolean(),
    lang: z.enum(languages).optional(),
    tellText: z.string().trim().max(1000).optional(),
    forceAlert: z.boolean().optional(),
    answers: z.record(
      z.string().regex(/^[a-zA-Z]+$/),
      z.array(z.string().trim().min(1).max(250)).min(1).max(8),
    ),
    submit: z.boolean(),
  })
  .strict();
function validateAnswers(a: Answers, submit: boolean, returning: boolean) {
  const list = plan(a, returning);
  const invalid = () => {
    throw new HttpError(400, 'ANSWER', 'Check answers.');
  };
  if (Object.keys(a).some((k) => !list.some((q) => q.id === k))) invalid();
  for (const q of list) {
    const values = a[q.id];
    if (!values) {
      if (submit) invalid();
      continue;
    }
    const v = values[0]!;
    if (values.length > 1 && (q.type !== 'many' || values.includes('none')))
      invalid();
    if (q.options && values.some((x) => !q.options!.includes(x))) invalid();
    if (q.type === 'days' && !/^\d{1,4}$/.test(v)) invalid();
    if (q.type === 'scale' && !/^([0-9]|10)$/.test(v)) invalid();
    if (
      q.type === 'temperature' &&
      v !== 'unknown' &&
      !/^\d{1,2}(\.\d)?$/.test(v)
    )
      invalid();
  }
}
kiosk.post('/progress', limit(240), validate(input), async (_req, res) => {
  const { key, share, answers, submit, lang, tellText, forceAlert } =
    input.parse(res.locals.input.body);
  if (!share && (!submit || Object.keys(answers).length)) throw conflict();
  const session = qrHash(key);
  const draft = await db.kioskDraft.findUnique({ where: { session } });
  if (!draft || draft.expiresAt <= new Date()) throw missing();
  const state = decrypt(draft);
  if (share) validateAnswers(answers, submit, !!state.previous);
  if (state.submitted || (state.share !== undefined && state.share !== share))
    throw conflict();
  const activeLang = lang ?? state.lang;
  const activeTell = tellText ?? state.tellText;
  const speechEmergency = activeTell
    ? detectEmergency(activeTell, activeLang)
    : { status: 'none' as const, matches: [], triggerWords: '' };
  const matches = [
    ...warnings(answers),
    ...(speechEmergency.status === 'alert'
      ? speechEmergency.matches.map((m) => ({
          field: 'tell',
          value: m.category,
          trigger: m.phrase,
        }))
      : forceAlert
        ? [
            {
              field: 'tell',
              value: 'emergency',
              trigger: activeTell || 'Unclear emergency answer',
            },
          ]
        : []),
  ];
  const newAlert = matches.some(
    (m) =>
      !state.alerts.some((v) => v.field === m.field && v.value === m.value),
  );
  const triggerWords =
    speechEmergency.triggerWords ||
    (forceAlert ? activeTell || 'Unclear emergency answer' : undefined) ||
    state.triggerWords;
  const translations: State['translations'] = { ...state.translations };
  if (share && state.previous && answers.changes && !state.carried) {
    const previous = await db.verifiedRecord.findFirstOrThrow({
      where: { cardId: draft.cardId, entryId: state.previous },
      include: { entry: true },
    });
    state.carried = readChart(previous.entry).lines.filter((line) =>
      basics.has(line.key),
    );
  }
  const answerLang = Object.fromEntries(
    Object.entries(answers).map(([k, v]) => [
      k,
      JSON.stringify(v) === JSON.stringify(state.answers[k])
        ? (state.answerLang?.[k] ?? state.lang)
        : activeLang,
    ]),
  );
  if (share && !newAlert) {
    await Promise.all([
      ...plan(answers, !!state.previous)
        .filter((q) => q.type === 'text')
        .map(async (q) => {
          const word = answers[q.id]?.[0];
          if (!word || word === 'none' || answerLang[q.id] === 'en') return;
          const text =
            (state.answers[q.id]?.[0] === word && state.translations[q.id]) ||
            (await translate(word, answerLang[q.id]!));
          if (text) translations[q.id] = text;
        }),
      (async () => {
        if (
          activeTell &&
          activeLang !== 'en' &&
          (tellText !== state.tellText || !state.translations.tell)
        ) {
          const text = await translate(activeTell, activeLang);
          if (text) translations.tell = text;
        }
      })(),
    ]);
  }
  async function write(tx: Prisma.TransactionClient, t?: OpToken) {
    if (t) {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${draft!.cardId},0))`;
      if (
        await tx.kioskDraft.findFirst({
          where: {
            cardId: draft!.cardId,
            token: {
              serviceDate: new Date(today()),
              status: { in: ['WAITING', 'CALLED', 'IN_CONSULTATION'] },
            },
          },
        })
      )
        throw conflict();
    }
    const revision = draft!.revision + 1;
    for (const match of matches)
      if (
        !state.alerts.some(
          (v) => v.field === match.field && v.value === match.value,
        )
      )
        state.alerts.push({ ...match, at: new Date().toISOString() });
    const next = {
      ...state,
      share,
      lang: activeLang,
      answerLang,
      answers,
      submitted: submit,
      translations,
      ...(activeTell ? { tellText: activeTell } : {}),
      ...(triggerWords ? { triggerWords } : {}),
    };
    const updated = await tx.kioskDraft.updateMany({
      where: {
        id: draft!.id,
        revision: draft!.revision,
        session,
        expiresAt: { gt: new Date() },
      },
      data: {
        revision,
        tokenId: t?.id,
        envelope: encrypt({ ...draft!, revision }, next),
      },
    });
    if (!updated.count) throw conflict();
  }
  let qrImage: string | undefined;
  let tokenId = draft.tokenId;
  if (!tokenId && (newAlert || submit)) {
    const department = await db.department.findUniqueOrThrow({
      where: { hospitalId_code: { hospitalId, code: 'GM' } },
    });
    const t = await issue(
      { role: 'PATIENT', id: randomUUID(), hospitalId: null },
      { hospitalId, departmentId: department.id },
      {
        email: `${draft.id}@one.invalid`,
        passwordHash: await argon2.hash(reference()),
        initialize: write,
      },
    );
    tokenId = t.id;
    qrImage = t.qrImage;
    publish(t);
  } else {
    const raw = reference();
    await db.$transaction(async (tx) => {
      if (tokenId) {
        const changed = await tx.opToken.updateMany({
          where: {
            id: tokenId,
            serviceDate: new Date(today()),
            status: { in: ['WAITING', 'CALLED', 'IN_CONSULTATION'] },
          },
          data: submit
            ? { qrReferenceHash: qrHash(raw) }
            : { updatedAt: new Date() },
        });
        if (!changed.count) throw conflict();
      }
      await write(tx);
    });
    if (submit) qrImage = (await qrCard(raw)).qrImage;
  }
  if (!tokenId) return res.json({});
  const token = await db.opToken.findUniqueOrThrow({ where: { id: tokenId } });
  refreshCare(summary(token));
  res.json({
    tokenNumber: token.tokenNumber,
    ...(submit ? { qrImage, ...(await position(token)) } : {}),
  });
});
export async function purgeDrafts() {
  await db.kioskDraft.deleteMany({ where: { expiresAt: { lte: new Date() } } });
}
