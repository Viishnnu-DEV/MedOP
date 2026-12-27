import type { Prisma, OpToken } from '@prisma/client';
import { queueOrder } from './queuePolicy';
export const messages = [
  'You are next',
  'Your token was called',
  'Delay announced',
  'Token cancelled',
] as const;
type Message = (typeof messages)[number];
export interface NotificationProvider {
  send(message: Message): void;
}
export class MockProvider implements NotificationProvider {
  send(message: Message) {
    void message;
  }
}
export const provider: NotificationProvider = new MockProvider();
export async function notify(
  tx: Prisma.TransactionClient,
  tokenId: string,
  kind: Message,
) {
  await tx.notice.create({ data: { tokenId, kind } });
  provider.send(kind);
}
export async function notifyNext(tx: Prisma.TransactionClient, t: OpToken) {
  const next = await tx.opToken.findFirst({
    where: {
      departmentId: t.departmentId,
      serviceDate: t.serviceDate,
      status: 'WAITING',
    },
    orderBy: queueOrder,
    select: { id: true, notices: { where: { kind: messages[0] }, take: 1 } },
  });
  if (next && !next.notices.length) await notify(tx, next.id, messages[0]);
}
