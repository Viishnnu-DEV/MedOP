import { Router } from 'express';
import { z } from 'zod';
import { consentPolicy, consentPurposes } from '@medichain/shared';
import { db } from '../../db';
import { authenticated, roles } from '../../middleware/auth';
import { validate } from '../../middleware/http';
import { limit } from '../auth/router';
import { changeConsent, openDecision, requireConsent } from './service';
import { changes } from '../../realtime/events';
import { verifyConsent } from '../verify/service';

export const consentRouter = Router();
const uuid = z.string().uuid().toLowerCase();
const purpose = z.enum(consentPurposes);
const input = z
  .object({
    hospitalId: uuid,
    dependentId: uuid.nullable().default(null),
    purpose,
    granted: z.boolean(),
    policy: z.literal(consentPolicy),
    revision: z.number().int().nonnegative(),
  })
  .strict();
consentRouter.use(authenticated, (_req, res, next) => {
  res.set('Cache-Control', 'private, no-store');
  next();
});
consentRouter.get('/', roles('PATIENT'), validate(), async (_req, res) => {
  const patientId = res.locals.user.id;
  const hospitals = await db.hospital.findMany({
    where: { OR: [{ isActive: true }, { consents: { some: { patientId } } }] },
    select: {
      id: true,
      name: true,
      isActive: true,
      consents: { where: { patientId }, orderBy: { revision: 'desc' } },
    },
    orderBy: { name: 'asc' },
  });
  res.json(
    hospitals.map(({ consents, ...hospital }) => ({
      ...hospital,
      history: consents.map((row) => ({
        dependentId: row.dependentId,
        ...openDecision(row),
      })),
    })),
  );
});
consentRouter.post(
  '/',
  roles('PATIENT'),
  limit(60),
  validate(input),
  async (_req, res) => {
    const { hospitalId, dependentId, revision, ...decision } = res.locals.input
      .body as z.infer<typeof input>;
    const scope = { patientId: res.locals.user.id, hospitalId, dependentId };
    res
      .status(201)
      .json(
        await db.$transaction((tx) =>
          changeConsent(tx, scope, decision, revision),
        ),
      );
    changes.emit('consent');
  },
);
consentRouter.post(
  '/verify',
  roles('PATIENT'),
  limit(40),
  validate(
    z
      .object({
        hospitalId: uuid,
        dependentId: uuid.nullable().default(null),
        revision: z.number().int().positive(),
      })
      .strict(),
  ),
  async (_req, res) => {
    const { hospitalId, dependentId, revision } = res.locals.input.body;
    res.json(
      await verifyConsent({
        patientId: res.locals.user.id,
        hospitalId,
        dependentId,
        revision,
      }),
    );
  },
);
consentRouter.post(
  '/check',
  roles('PATIENT', 'NURSE', 'DOCTOR'),
  limit(90),
  validate(z.object({ tokenId: uuid, purpose }).strict()),
  async (_req, res) => {
    const { tokenId, purpose } = res.locals.input.body;
    await db.$transaction((tx) =>
      requireConsent(tx, res.locals.user, tokenId, purpose),
    );
    res.sendStatus(204);
  },
);
