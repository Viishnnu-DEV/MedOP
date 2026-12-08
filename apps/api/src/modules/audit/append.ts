import { randomUUID } from 'node:crypto';
import type { Prisma, OpToken, EventType, Status } from '@prisma/client';
import { eventHash } from '../../lib/canonical';
export function append(
  tx: Prisma.TransactionClient,
  token: OpToken,
  deptRef: string,
  actorId: string,
  eventType: EventType,
  oldStatus: Status | null,
  reason?: string,
) {
  const id = randomUUID(),
    createdAt = new Date();
  const hash = eventHash({
    eventId: id,
    eventType,
    tokenRef: token.publicRef,
    deptRef,
    oldStatus,
    newStatus: token.status,
    occurredAt: createdAt,
  });
  return tx.queueEvent.create({
    data: {
      id,
      createdAt,
      tokenId: token.id,
      actorId,
      eventType,
      oldStatus,
      newStatus: token.status,
      eventHash: hash,
      reason,
    },
  });
}
