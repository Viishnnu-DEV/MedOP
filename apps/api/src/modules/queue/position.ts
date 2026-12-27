import { db } from '../../db';
import type { OpToken } from '@prisma/client';
import { wait } from '../../lib/wait';
import { before } from './queuePolicy';
export async function position(t: OpToken) {
  const where = { departmentId: t.departmentId, serviceDate: t.serviceDate };
  const [d, ahead, completed] = await Promise.all([
    db.department.findUniqueOrThrow({ where: { id: t.departmentId } }),
    db.opToken.count({
      where: {
        ...where,
        OR: [
          { status: 'WAITING', ...before(t) },
          { status: { in: ['CALLED', 'IN_CONSULTATION'] } },
        ],
      },
    }),
    db.opToken.findMany({
      where: { ...where, status: 'COMPLETED' },
      orderBy: { updatedAt: 'desc' },
      take: 20,
      select: {
        events: {
          where: {
            eventType: {
              in: ['CONSULTATION_STARTED', 'CONSULTATION_COMPLETED'],
            },
          },
          orderBy: { createdAt: 'asc' },
          select: { createdAt: true },
        },
      },
    }),
  ]);
  const samples = completed.flatMap(({ events: [a, b] }) =>
    a && b ? [(+b.createdAt - +a.createdAt) / 60000] : [],
  );
  return wait(t.status === 'WAITING' ? ahead : 0, samples, d.avgConsultMinutes);
}
