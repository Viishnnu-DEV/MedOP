import type { Prisma, OpToken } from '@prisma/client';
// PostgreSQL ASC puts nulls last. Within each tier ties retain FIFO order.
export const queueOrder: Prisma.OpTokenOrderByWithRelationInput[] = [
  { escalatedAt: 'asc' },
  { sequence: 'asc' },
];
export function before(
  t: Pick<OpToken, 'sequence' | 'escalatedAt'>,
): Prisma.OpTokenWhereInput {
  return {
    OR: [
      { escalatedAt: t.escalatedAt ? { lt: t.escalatedAt } : { not: null } },
      { escalatedAt: t.escalatedAt, sequence: { lt: t.sequence } },
    ],
  };
}
export async function fifo(
  tx: Prisma.TransactionClient,
  departmentId: string,
  date: string,
) {
  const rows = await tx.$queryRaw<
    { id: string }[]
  >`SELECT id FROM op_tokens WHERE department_id=${departmentId}::uuid AND service_date=${date}::date AND status='WAITING' ORDER BY escalated_at ASC NULLS LAST, sequence LIMIT 1 FOR UPDATE SKIP LOCKED`;
  return rows[0]?.id;
}
export const queuePolicy = { next: fifo };
