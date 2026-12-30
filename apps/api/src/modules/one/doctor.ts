import { Router } from 'express';
import { z } from 'zod';
import { db } from '../../db';
import { validate } from '../../middleware/http';
import { authenticated, roles } from '../../middleware/auth';
import { changes, publish, refreshCare } from '../../realtime/events';
import { idParam, missing } from '../hospitals/router';
import { queueOrder } from '../queue/queuePolicy';
import { departmentFor } from '../queue/access';
import { notifyNext } from '../queue/notices';
import { conflict, summary, today, type Actor } from '../tokens/service';
import { append } from '../audit/append';
import { privateVerdict } from '../verify/private';
import { openEnvelope } from '../intake/service';
import {
  chartHash,
  decrypt,
  encrypt,
  readChart,
  reported,
  saveChart,
} from './storage';
import { limit } from '../auth/router';
export const doctor = Router();
doctor.use(authenticated, roles('DOCTOR'));
const assigned = (actor: Actor) => ({
  hospitalId: actor.hospitalId ?? '',
  department: {
    isActive: true,
    hospital: { isActive: true },
    assignments: { some: { userId: actor.id } },
  },
});
const entries = {
  where: { verifiedRecord: { isNot: null } },
  orderBy: { revision: 'desc' as const },
  take: 1,
  include: {
    verifiedRecord: true,
    signature: { include: { proof: { include: { anchor: true } } } },
  },
};
doctor.get('/queue/:id', validate(undefined, idParam), async (_req, res) => {
  const actor = res.locals.user,
    departmentId = res.locals.input.params.id;
  await departmentFor(actor, departmentId);
  const tokens = await db.opToken.findMany({
    where: {
      ...assigned(actor),
      departmentId,
      serviceDate: new Date(today()),
      status: { in: ['WAITING', 'CALLED', 'IN_CONSULTATION', 'COMPLETED'] },
    },
    orderBy: queueOrder,
    include: { entries, kioskDraft: { include: { card: true } } },
  });
  res.json(
    tokens.map((t) => {
      const d = t.kioskDraft;
      const entry = t.entries[0];
      const draft =
        d && d.expiresAt > new Date() && decrypt(d).share ? d : null;
      const chart = entry
        ? {
            ...readChart(entry),
            sealed: entry.signature?.proof?.anchor.status === 'CONFIRMED',
          }
        : draft
          ? reported(draft)
          : null;
      return {
        ...summary(t),
        createdAt: t.createdAt.toISOString(),
        chart,
        revision: draft?.revision ?? 0,
        moved: !!t.escalatedAt,
      };
    }),
  );
});
doctor.get('/history/:id', validate(undefined, idParam), async (_req, res) => {
  const scope = assigned(res.locals.user);
  const t = await db.opToken.findFirst({
    where: {
      ...scope,
      id: res.locals.input.params.id,
      serviceDate: new Date(today()),
    },
    include: { entries, kioskDraft: true },
  });
  if (!t) throw missing();
  const d = t.kioskDraft;
  const cardId =
    t.entries[0]?.verifiedRecord?.cardId ??
    (d && d.expiresAt > new Date() && decrypt(d).share ? d.cardId : null);
  if (!cardId) throw missing();
  const records = await db.verifiedRecord.findMany({
    where: { cardId, entry: { token: scope, id: { not: t.entries[0]?.id } } },
    include: { entry: true },
    orderBy: [{ entry: { createdAt: 'desc' } }, { entry: { revision: 'desc' } }],
  });
  res.json(records.map((r) => readChart(r.entry)));
});
const action = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('ack') }).strict(),
  z
    .object({
      kind: z.literal('move'),
      reason: z.string().trim().min(3).max(300),
    })
    .strict(),
  z
    .object({
      kind: z.literal('save'),
      version: z.number().int().nonnegative(),
      revision: z.number().int().nonnegative(),
      notes: z.string().trim().max(1500),
      prescription: z.string().trim().max(1500).optional(),
      edits: z.record(
        z.string().regex(/^[a-zA-Z]+$/),
        z.string().trim().min(1).max(500),
      ),
    })
    .strict(),
]);
doctor.post(
  '/visit/:id',
  limit(100),
  validate(action, idParam),
  async (_req, res) => {
    const tokenId: string = res.locals.input.params.id,
      actor = res.locals.user,
      op = action.parse(res.locals.input.body);
    const result = await db.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM op_tokens WHERE id=${tokenId}::uuid FOR UPDATE`;
      const t = await tx.opToken.findFirst({
        where: {
          ...assigned(actor),
          id: tokenId,
          serviceDate: new Date(today()),
        },
        include: {
          entries,
          kioskDraft: { include: { card: true } },
          department: true,
        },
      });
      if (!t) throw missing();
      const d = t.kioskDraft,
        entry = t.entries[0];
      if (!entry && (!d || d.expiresAt <= new Date() || !decrypt(d).share))
        throw missing();
      const chart = entry ? readChart(entry) : reported(d!);
      if (op.kind === 'save') {
        if (
          !['IN_CONSULTATION', ...(entry ? ['COMPLETED'] : [])].includes(
            t.status,
          ) ||
          chart.version !== op.version ||
          (d?.revision ?? 0) !== op.revision ||
          chart.alerts.some((a) => !a.ack)
        )
          throw conflict();
        for (const [key, value] of Object.entries(op.edits)) {
          const line = chart.lines.find((l) => l.key === key);
          if (!line) throw conflict();
          line.english = value;
          line.translated = false;
          line.untranslated = false;
        }
        chart.notes = op.notes;
        if (op.prescription !== undefined) {
          chart.prescription = op.prescription;
        }
        await saveChart(
          tx,
          tokenId,
          entry?.verifiedRecord?.cardId ?? d!.cardId,
          actor.id,
          chart,
        );
        if (d)
          await tx.kioskDraft.delete({
            where: { id: d.id, revision: d.revision },
          });
      } else {
        if (!d || !chart.alerts.length || t.status === 'COMPLETED')
          throw conflict();
        const state = decrypt(d);
        const now = new Date();
        if (op.kind === 'ack') {
          if (!state.alerts.some((a) => !a.ack)) throw conflict();
          for (const a of state.alerts) a.ack ??= now.toISOString();
        } else {
          if (t.status !== 'WAITING' || t.escalatedAt) throw conflict();
          const first = await tx.opToken.aggregate({
            where: {
              departmentId: t.departmentId,
              serviceDate: t.serviceDate,
              status: 'WAITING',
            },
            _min: { escalatedAt: true },
          });
          const updated = await tx.opToken.update({
            where: { id: t.id },
            data: {
              escalatedAt: new Date(+(first._min.escalatedAt ?? now) - 1),
            },
          });
          await append(
            tx,
            updated,
            t.department.publicRef,
            actor.id,
            'ORDER_ADJUSTED',
            t.status,
            undefined,
            now,
          );
          await notifyNext(tx, updated);
        }
        const revision = d.revision + 1;
        await tx.kioskDraft.update({
          where: { id: d.id, revision: d.revision },
          data: { revision, envelope: encrypt({ ...d, revision }, state) },
        });
        await tx.adminAuditLog.create({
          data: {
            actorId: actor.id,
            action: op.kind === 'ack' ? 'ALERT_ACK' : 'ORDER_ADJUSTED',
            targetType: 'token',
            targetId: t.id,
            details:
              op.kind === 'move'
                ? { reason: sealReason(t.id, now, op.reason) }
                : {},
          },
        });
      }
      return summary(t);
    });
    if (op.kind === 'move') publish(result);
    else refreshCare(result);
    if (op.kind === 'save') changes.emit('chart');
    res.sendStatus(204);
  },
);
import { seal } from '../intake/service';
function sealReason(tokenId: string, createdAt: Date, reason: string) {
  return {
    createdAt: createdAt.toISOString(),
    value: seal({ id: tokenId, tokenId, step: 0, createdAt }, 'visit', {
      reason,
    }),
  };
}
doctor.post(
  '/check/:id',
  limit(60),
  validate(z.object({ alter: z.boolean().optional() }).strict(), idParam),
  async (_req, res) => {
    const row = await db.visitEntry.findFirst({
      where: {
        id: res.locals.input.params.id,
        verifiedRecord: { isNot: null },
        token: assigned(res.locals.user),
      },
      include: {
        signature: { include: { proof: { include: { anchor: true } } } },
      },
    });
    if (!row?.signature?.envelope) throw missing();
    const alter = res.locals.input.body.alter;
    if (alter && process.env.NODE_ENV === 'production') throw missing();
    try {
      const { salt } = z
        .object({ salt: z.string().length(64) })
        .parse(
          openEnvelope(
            { ...row, step: row.revision, envelope: row.signature.envelope },
            'form-salt',
          ),
        );
      const hash = chartHash(salt, alter ? row.envelope + 'x' : row.envelope);
      const { verdict } = await privateVerdict(row.signature, hash);
      res.json({
        result:
          verdict === 'VERIFIED'
            ? 'Unchanged'
            : verdict === 'MISMATCH'
              ? 'Changed'
              : verdict === 'PENDING_ANCHOR'
                ? 'Waiting'
                : 'Unavailable',
      });
    } catch {
      res.json({ result: 'Unavailable' });
    }
  },
);
