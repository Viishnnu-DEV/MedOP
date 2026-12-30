import { randomUUID } from 'node:crypto';
import { Router } from 'express';
import { z } from 'zod';
import type { Prisma } from '@prisma/client';
import type { StaffAlert } from '@medichain/shared';
import { db } from '../../db';
import { refreshCare } from '../../realtime/events';
import { authenticated, roles } from '../../middleware/auth';
import { HttpError, validate } from '../../middleware/http';
import { requireConsent } from '../consent/service';
import { missing } from '../hospitals/router';
import { today, type Actor } from '../tokens/service';
import { limit } from '../auth/router';
import { evaluate, input, readAnswer, seal, timing } from './service';

export const intakeRouter = Router();
const params = z.object({ id: z.string().uuid().toLowerCase() }).strict();
const staff = roles('DOCTOR', 'NURSE');
intakeRouter.use(authenticated, (_req, res, next) => {
  res.set('Cache-Control', 'private, no-store');
  next();
});
async function progress(
  tx: Prisma.TransactionClient,
  actor: Actor,
  tokenId: string,
  answer?: z.infer<typeof input>,
) {
  await requireConsent(tx, actor, tokenId, 'INTAKE', true);
  const token = await tx.opToken.findUniqueOrThrow({
    where: { id: tokenId },
    select: { tokenNumber: true, intake: true, departmentId: true },
  });
  let step = token.intake.length;
  let warning = token.intake.some((row) => readAnswer(row).rule !== null);
  if (answer) {
    if (step !== answer.step)
      throw new HttpError(
        409,
        'STALE_STEP',
        'Reload the questionnaire to resume.',
      );
    const record = { id: randomUUID(), tokenId, step, createdAt: new Date() };
    const payload = evaluate(answer);
    await tx.intakeAnswer.create({
      data: { ...record, envelope: seal(record, 'answer', payload) },
    });
    step++;
    warning ||= !!payload.rule;
  }
  return {
    departmentId: token.departmentId,
    progress: { tokenNumber: token.tokenNumber, step, warning },
  };
}
intakeRouter.get(
  '/visits/:id',
  roles('PATIENT'),
  validate(undefined, params),
  async (_req, res) => {
    res.json(
      (
        await db.$transaction((tx) =>
          progress(tx, res.locals.user, res.locals.input.params.id),
        )
      ).progress,
    );
  },
);
intakeRouter.post(
  '/visits/:id',
  roles('PATIENT'),
  limit(100),
  validate(input, params),
  async (_req, res) => {
    const saved = await db.$transaction((tx) =>
      progress(
        tx,
        res.locals.user,
        res.locals.input.params.id,
        res.locals.input.body,
      ),
    );
    refreshCare({ departmentId: saved.departmentId, serviceDate: today() });
    res.status(201).json(saved.progress);
  },
);
intakeRouter.get('/alerts', staff, validate(), async (_req, res) => {
  const actor: Actor = res.locals.user;
  if (!actor.hospitalId) throw missing();
  const tokens = await db.opToken.findMany({
    where: {
      hospitalId: actor.hospitalId,
      serviceDate: new Date(today()),
      status: { in: ['WAITING', 'CALLED', 'IN_CONSULTATION'] },
      intake: { some: {} },
      department:
        actor.role === 'NURSE'
          ? { nurseAssignments: { some: { userId: actor.id } } }
          : { assignments: { some: { userId: actor.id } } },
    },
    select: {
      id: true,
      tokenNumber: true,
      departmentId: true,
      department: { select: { name: true } },
    },
  });
  const alerts: StaffAlert[] = [];
  for (const token of tokens) {
    // One short transaction per profile avoids locking unrelated patients together.
    const rows = await db.$transaction(async (tx) => {
      try {
        await requireConsent(tx, actor, token.id, 'INTAKE');
      } catch (e) {
        if (e instanceof HttpError && [403, 404].includes(e.status)) return [];
        throw e;
      }
      return tx.intakeAnswer.findMany({
        where: { tokenId: token.id },
        include: { acknowledgement: true },
        orderBy: { step: 'asc' },
      });
    });
    for (const row of rows) {
      const { rule, question, version } = readAnswer(row);
      if (!rule) continue;
      const ack = row.acknowledgement?.createdAt ?? null;
      alerts.push({
        id: row.id,
        tokenNumber: token.tokenNumber,
        department: token.department.name,
        departmentId: token.departmentId,
        question,
        version,
        raisedAt: row.createdAt.toISOString(),
        acknowledgedAt: ack?.toISOString() ?? null,
        ...timing(row.createdAt, ack),
      });
    }
  }
  res.json(
    alerts.sort(
      (a, b) =>
        Number(!!a.acknowledgedAt) - Number(!!b.acknowledgedAt) ||
        a.raisedAt.localeCompare(b.raisedAt),
    ),
  );
});
intakeRouter.post(
  '/alerts/:id/acknowledge',
  staff,
  limit(100),
  validate(undefined, params),
  async (_req, res) => {
    const actor: Actor = res.locals.user;
    const departmentId = await db.$transaction(async (tx) => {
      const answerId = res.locals.input.params.id;
      const row = await tx.intakeAnswer.findUnique({ where: { id: answerId } });
      if (!row) throw missing();
      await requireConsent(tx, actor, row.tokenId, 'INTAKE');
      if (!readAnswer(row).rule) throw missing();
      const createdAt = new Date();
      const envelope = seal({ ...row, createdAt }, 'ack', {
        actorId: actor.id,
        role: actor.role,
      });
      await tx.intakeAcknowledgement.create({
        data: { answerId, createdAt, envelope },
      });
      return (
        await tx.opToken.findUniqueOrThrow({
          where: { id: row.tokenId },
          select: { departmentId: true },
        })
      ).departmentId;
    });
    refreshCare({ departmentId, serviceDate: today() });
    res.sendStatus(204);
  },
);
