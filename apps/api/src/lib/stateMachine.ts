import type { EventType, Role, TokenStatus } from '@medichain/shared';
import { HttpError } from '../middleware/http';
const clinical: Role[] = ['DOCTOR', 'QUEUE_MANAGER'];
const desk: Role[] = [...clinical, 'RECEPTIONIST'];
type Rule = [TokenStatus, TokenStatus, Role[], EventType, boolean];
const rules: Rule[] = [
  ['WAITING', 'CALLED', clinical, 'TOKEN_CALLED', false],
  ['CALLED', 'IN_CONSULTATION', clinical, 'CONSULTATION_STARTED', false],
  ['IN_CONSULTATION', 'COMPLETED', clinical, 'CONSULTATION_COMPLETED', false],
  [
    'WAITING',
    'CANCELLED',
    ['PATIENT', 'RECEPTIONIST', 'QUEUE_MANAGER'],
    'TOKEN_CANCELLED',
    true,
  ],
  ['CALLED', 'NO_SHOW', desk, 'TOKEN_NO_SHOW', true],
  ['NO_SHOW', 'WAITING', desk, 'TOKEN_REQUEUED', true],
  ['CALLED', 'WAITING', desk, 'CORRECTION_RECORDED', true],
];
export function transition(
  from: TokenStatus,
  to: TokenStatus,
  role: Role,
  allowRequeue: boolean,
  reason?: string,
) {
  const rule = rules.find(([a, b]) => from === a && to === b);
  if (!rule || (from === 'NO_SHOW' && !allowRequeue))
    throw new HttpError(
      409,
      'INVALID_TRANSITION',
      'Queue transition is not allowed.',
    );
  if (!rule[2].includes(role))
    throw new HttpError(403, 'FORBIDDEN', 'Permission denied.');
  if (
    rule[4] &&
    (!reason || reason.trim().length < 3 || reason.trim().length > 500)
  )
    throw new HttpError(
      400,
      'REASON_REQUIRED',
      'Provide a reason (3–500 characters).',
    );
  return rule[3];
}
