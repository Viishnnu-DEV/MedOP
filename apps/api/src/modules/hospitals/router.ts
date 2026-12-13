import { Router } from 'express';
import { z } from 'zod';
import { db } from '../../db';
import { HttpError, validate } from '../../middleware/http';
export const directory = Router();
export const idParam = z.object({ id: z.string().uuid() }).strict();
export const missing = () => new HttpError(404, 'NOT_FOUND', 'Not found.');
directory.get('/hospitals', validate(), async (_req, res) =>
  res.json(
    await db.hospital.findMany({
      where: { isActive: true },
      select: { id: true, name: true, address: true },
      orderBy: { name: 'asc' },
    }),
  ),
);
directory.get(
  '/hospitals/:id/departments',
  validate(undefined, idParam),
  async (_req, res) => {
    const hospital = await db.hospital.findFirst({
      where: { id: res.locals.input.params.id, isActive: true },
      select: {
        departments: {
          where: { isActive: true },
          select: {
            id: true,
            name: true,
            code: true,
            tokenIssuanceOpen: true,
            serviceHours: true,
            holidays: true,
            closedDays: true,
          },
          orderBy: { name: 'asc' },
        },
      },
    });
    if (!hospital) throw missing();
    const now = new Date();
    res.json(
      hospital.departments.map(({ holidays, closedDays, ...d }) => ({
        ...d,
        tokenIssuanceOpen:
          d.tokenIssuanceOpen &&
          !holidays.includes(now.toISOString().slice(0, 10)) &&
          !closedDays.includes(now.getUTCDay()),
      })),
    );
  },
);
