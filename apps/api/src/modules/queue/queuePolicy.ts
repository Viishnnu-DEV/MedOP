import type { Prisma } from '@prisma/client';
export async function fifo(
  tx: Prisma.TransactionClient,
  departmentId: string,
  date: string,
) {
  const rows = await tx.$queryRaw<
    { id: string }[]
  >`SELECT id FROM op_tokens WHERE department_id=${departmentId}::uuid AND service_date=${date}::date AND status='WAITING' ORDER BY sequence LIMIT 1 FOR UPDATE SKIP LOCKED`;
  return rows[0]?.id;
}
export const queuePolicy = { next: fifo };
