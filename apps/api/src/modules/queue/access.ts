import { db } from '../../db';
import { forbidden, type Actor } from '../tokens/service';
import { missing } from '../hospitals/router';
export async function departmentFor(actor: Actor, id: string) {
  if (
    !actor.hospitalId ||
    !['DOCTOR', 'QUEUE_MANAGER', 'RECEPTIONIST', 'ADMIN'].includes(actor.role)
  )
    throw forbidden();
  const d = await db.department.findFirst({
    where: {
      id,
      hospitalId: actor.hospitalId,
      ...(actor.role === 'DOCTOR'
        ? { assignments: { some: { userId: actor.id } } }
        : {}),
    },
  });
  if (!d) throw missing();
  return d;
}
