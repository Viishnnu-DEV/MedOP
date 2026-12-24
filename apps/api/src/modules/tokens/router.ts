import { Router } from 'express';
import pino from 'pino';
import { z } from 'zod';
import { authenticated, roles } from '../../middleware/auth';
import { validate } from '../../middleware/http';
import { db } from '../../db';
import { idParam, missing } from '../hospitals/router';
import { limit } from '../auth/router';
import { issue, issueInput, summary, scope, conflict } from './service';
import { qrCard, qrHash, reference } from '../../lib/qr';
import { publish } from '../../realtime/events';
import { position } from '../queue/position';
export const tokens = Router();
const log = pino({ base: undefined });
tokens.post(
  '/patients/lookup',
  authenticated,
  roles('RECEPTIONIST'),
  limit(20),
  validate(
    z
      .object({ identifier: z.string().trim().toLowerCase().min(1).max(254) })
      .strict(),
  ),
  async (_req, res) => {
    const identifier = res.locals.input.body.identifier;
    const patient = await db.user.findFirst({
      where: {
        role: 'PATIENT',
        isActive: true,
        ...(/^op-[0-9a-f]{12}$/.test(identifier)
          ? {
              patientNumbers: {
                some: {
                  hospitalId: res.locals.user.hospitalId,
                  number: identifier.toUpperCase(),
                },
              },
            }
          : {
              patientNumbers: {
                some: { hospitalId: res.locals.user.hospitalId },
              },
              OR: [{ email: identifier }, { phone: identifier }],
            }),
      },
      select: { id: true },
    });
    if (!patient) throw missing();
    res.json(patient);
  },
);
tokens.post(
  '/tokens',
  authenticated,
  roles('PATIENT', 'RECEPTIONIST'),
  limit(100),
  validate(issueInput),
  async (_req, res) => {
    const t = await issue(res.locals.user, res.locals.input.body);
    publish(t);
    res.status(201).json(t);
  },
);
tokens.get(
  '/me/tokens',
  authenticated,
  roles('PATIENT'),
  validate(),
  async (_req, res) =>
    res.json(
      (
        await db.opToken.findMany({
          where: scope(res.locals.user),
          orderBy: { createdAt: 'desc' },
        })
      ).map(summary),
    ),
);
tokens.get(
  '/tokens/:id',
  authenticated,
  validate(undefined, idParam),
  async (_req, res) => {
    const t = await db.opToken.findFirst({
      where: { ...scope(res.locals.user), id: res.locals.input.params.id },
      include: {
        department: { include: { hospital: true } },
        dependent: { select: { alias: true } },
      },
    });
    if (!t) throw missing();
    const serving = await db.opToken.findFirst({
      where: {
        departmentId: t.departmentId,
        serviceDate: t.serviceDate,
        status: { in: ['CALLED', 'IN_CONSULTATION'] },
      },
      orderBy: { sequence: 'desc' },
      select: { tokenNumber: true },
    });
    const number =
      res.locals.user.role === 'PATIENT' && !t.dependentId
        ? await db.hospitalPatient.findUnique({
            where: {
              hospitalId_patientId: {
                hospitalId: t.hospitalId,
                patientId: t.patientId,
              },
            },
            select: { number: true },
          })
        : null;
    res.set('Cache-Control', 'private, no-store').json({
      ...summary(t),
      hospitalNumber: number?.number,
      ...(await position(t)),
      hospital: t.department.hospital.name,
      department: t.department.name,
      serving: serving?.tokenNumber,
      paused: t.department.paused,
      bulletin: t.department.bulletin,
      hold: t.hold,
      holdUntil: t.holdUntil,
      ...(res.locals.user.role === 'PATIENT'
        ? {
            receipt: t.receipt,
            rated: !!t.rating,
            dependent: t.dependent?.alias,
          }
        : {}),
    });
  },
);
tokens.post(
  '/tokens/:id/qr/regenerate',
  authenticated,
  roles('PATIENT', 'RECEPTIONIST'),
  validate(undefined, idParam),
  async (_req, res) => {
    const raw = reference();
    const changed = await db.opToken.updateMany({
      where: {
        ...scope(res.locals.user),
        id: res.locals.input.params.id,
        qrExpiresAt: { gt: new Date() },
        status: { in: ['WAITING', 'CALLED', 'IN_CONSULTATION'] },
      },
      data: { qrReferenceHash: qrHash(raw) },
    });
    if (!changed.count) throw missing();
    res.json(await qrCard(raw));
  },
);
tokens.post(
  '/tokens/verify',
  (_req, res, next) => {
    res.on('finish', () =>
      log.info({ success: res.statusCode === 200 }, 'qr.verify'),
    );
    next();
  },
  authenticated,
  roles('RECEPTIONIST', 'DOCTOR', 'QUEUE_MANAGER', 'ADMIN'),
  limit(60),
  validate(
    z.object({ reference: z.string().regex(/^[A-Za-z0-9_-]{43}$/) }).strict(),
  ),
  async (_req, res) => {
    const t = await db.opToken.findFirst({
      where: {
        ...scope(res.locals.user),
        qrReferenceHash: qrHash(res.locals.input.body.reference),
      },
      include: { department: { select: { name: true } } },
    });
    if (!t) throw missing();
    if (
      t.qrExpiresAt <= new Date() ||
      !['WAITING', 'CALLED', 'IN_CONSULTATION'].includes(t.status)
    )
      throw conflict();
    res.json({
      tokenNumber: t.tokenNumber,
      department: t.department.name,
      serviceDate: t.serviceDate.toISOString().slice(0, 10),
      status: t.status,
    });
  },
);
