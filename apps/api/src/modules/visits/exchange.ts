import { randomUUID, createHmac } from 'node:crypto';
import { Router } from 'express';
import { z } from 'zod';
import type { VisitExchange } from '@medichain/shared';
import { env } from '../../config';
import { db } from '../../db';
import { authenticated, roles } from '../../middleware/auth';
import { validate } from '../../middleware/http';
import { limit } from '../auth/router';
import { requireExchange } from '../consent/service';
import { seal } from '../intake/service';
import { conflict, forbidden, type Actor } from '../tokens/service';
import { patientAction, record } from './record';
import { bundle } from './fhir';

const params = z.object({ id: z.string().uuid() }).strict();
async function exchange(
  actor: Actor,
  tokenId: string,
  op?: z.infer<typeof patientAction>,
) {
  return db.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM op_tokens WHERE id=${tokenId}::uuid FOR UPDATE`;
    const team = await requireExchange(tx, actor, tokenId);
    const t = await tx.opToken.findUniqueOrThrow({
      where: { id: tokenId },
      select: {
        tokenNumber: true,
        status: true,
        serviceDate: true,
        hospitalId: true,
        dependentId: true,
        entries: { orderBy: { revision: 'asc' } },
        intake: {
          orderBy: { step: 'asc' },
          include: { acknowledgement: { select: { createdAt: true } } },
        },
      },
    });
    const { items, assessment, followUp, sandbox } = record(
      t.intake,
      t.entries,
      true,
    );
    const revision = t.entries.length + t.intake.length;
    const canEnter =
      team &&
      ['WAITING', 'CALLED'].includes(t.status) &&
      !items.some((i) => i.key === 'ayush-system');
    if (op) {
      if (op.kind === 'ayush' && !team) throw forbidden();
      if (
        op.revision !== revision ||
        (op.kind === 'ayush' ? !canEnter : op.linked === sandbox)
      )
        throw conflict();
      const row = {
        id: randomUUID(),
        tokenId,
        revision: t.entries.length + 1,
        createdAt: new Date(),
      };
      const envelope = seal({ ...row, step: row.revision }, 'visit', {
        op,
        actorId: actor.id,
        role: actor.role,
      });
      await tx.visitEntry.create({ data: { ...row, envelope } });
    }
    // This is deliberately not a national identifier. Never accept an external number.
    const abha = sandbox
      ? 'DEMO-' +
        createHmac('sha256', env.JWT_SECRET)
          .update(
            JSON.stringify([
              'abha-sandbox',
              t.hospitalId,
              actor.id,
              t.dependentId,
            ]),
          )
          .digest('hex')
          .slice(0, 16)
          .toUpperCase()
      : null;
    const view: VisitExchange = {
      tokenNumber: t.tokenNumber,
      status: t.status,
      revision,
      canEnter,
      items,
      assessment,
      followUp,
      abha,
    };
    return { view, date: t.serviceDate };
  });
}
export const exchangeRouter = Router();
exchangeRouter.use(authenticated, roles('PATIENT'), (_req, res, next) => {
  res.set('Cache-Control', 'private, no-store');
  next();
});
exchangeRouter.get('/:id', validate(undefined, params), async (_req, res) => {
  res.json((await exchange(res.locals.user, res.locals.input.params.id)).view);
});
exchangeRouter.post(
  '/:id',
  limit(30),
  validate(patientAction, params),
  async (_req, res) => {
    await exchange(
      res.locals.user,
      res.locals.input.params.id,
      res.locals.input.body,
    );
    res.sendStatus(204);
  },
);
exchangeRouter.get(
  '/:id/fhir',
  limit(20),
  validate(undefined, params),
  async (_req, res) => {
    const { view, date } = await exchange(
      res.locals.user,
      res.locals.input.params.id,
    );
    res
      .attachment('demo-visit.fhir.json')
      .type('application/fhir+json')
      .json(bundle(view, date));
  },
);
