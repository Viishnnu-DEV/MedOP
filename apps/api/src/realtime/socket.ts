import { Server } from 'socket.io';
import type { Server as HttpServer } from 'node:http';
import { parse } from 'cookie';
import { z } from 'zod';
import { env } from '../config';
import { auth } from '../modules/auth/service';
import { db } from '../db';
import { departmentFor } from '../modules/queue/access';
import { changes, type Notice } from './events';
const room = z.union([
  z.object({ tokenId: z.string().uuid() }).strict(),
  z
    .object({ departmentId: z.string().uuid(), serviceDate: z.string().date() })
    .strict(),
]);
export function realtime(server: HttpServer) {
  const io = new Server(server, {
    cors: { origin: env.CORS_ORIGIN, credentials: true },
    allowRequest: (req, done) =>
      done(null, req.headers.origin === env.CORS_ORIGIN),
  });
  io.use(async (socket, next) => {
    try {
      await auth.current(parse(socket.handshake.headers.cookie ?? '').access);
      next();
    } catch {
      next(Error('Sign in required.'));
    }
  });
  io.on('connection', (socket) => {
    const token = parse(socket.handshake.headers.cookie ?? '').access;
    async function authorized(value: z.infer<typeof room>) {
      const actor = await auth.current(token);
      if ('tokenId' in value)
        return (
          actor.role === 'PATIENT' &&
          !!(await db.opToken.findFirst({
            where: { id: value.tokenId, patientId: actor.id },
            select: { id: true },
          }))
        );
      if (actor.role === 'NURSE')
        return (
          !!actor.hospitalId &&
          !!(await db.nurseAssignment.findFirst({
            where: {
              userId: actor.id,
              departmentId: value.departmentId,
              department: {
                hospitalId: actor.hospitalId,
                isActive: true,
                hospital: { isActive: true },
              },
            },
            select: { departmentId: true },
          }))
        );
      return !!(await departmentFor(actor, value.departmentId));
    }
    socket.on('join', async (input) => {
      try {
        const value = room.parse(input);
        if (!(await authorized(value))) return;
        const key =
          'tokenId' in value
            ? `t:${value.tokenId}`
            : `d:${value.departmentId}:${value.serviceDate}`;
        await socket.join(key);
      } catch {
        /* Invalid or unauthorized subscriptions receive no data. */
      }
    });
    async function notify(t: Notice) {
      try {
        if (
          socket.rooms.has(`t:${t.id}`) &&
          (await authorized({ tokenId: t.id }))
        )
          socket.emit('token:update', { tokenId: t.id });
        if (
          socket.rooms.has(`d:${t.departmentId}:${t.serviceDate}`) &&
          (await authorized(t))
        )
          socket.emit('queue:update', {
            departmentId: t.departmentId,
            serviceDate: t.serviceDate,
          });
      } catch {
        socket.disconnect(true);
      }
    }
    async function refresh(
      value: Pick<Notice, 'departmentId' | 'serviceDate'>,
    ) {
      if (!socket.rooms.has(`d:${value.departmentId}:${value.serviceDate}`))
        return;
      try {
        const actor = await auth.current(token);
        if (
          (actor.role === 'DOCTOR' || actor.role === 'NURSE') &&
          (await authorized(value))
        )
          socket.emit('queue:update', value);
      } catch {
        socket.disconnect(true);
      }
    }
    changes.on('change', notify);
    changes.on('care', refresh);
    socket.once('disconnect', () => {
      changes.off('change', notify);
      changes.off('care', refresh);
    });
  });
}
