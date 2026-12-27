import { id } from 'ethers';
import type { EventType, TokenStatus } from '@medichain/shared';
export interface CanonicalEvent {
  eventId: string;
  eventType: EventType;
  tokenRef: string;
  deptRef: string;
  oldStatus: TokenStatus | null;
  newStatus: TokenStatus;
  occurredAt: Date;
}
export function canonical(e: CanonicalEvent) {
  return JSON.stringify({
    v: e.eventType === 'ORDER_ADJUSTED' ? 3 : 1,
    eventId: e.eventId,
    eventType: e.eventType,
    tokenRef: e.tokenRef,
    deptRef: e.deptRef,
    oldStatus: e.oldStatus,
    newStatus: e.newStatus,
    occurredAt: e.occurredAt.toISOString(),
  });
}
export const eventHash = (event: CanonicalEvent) => id(canonical(event));
