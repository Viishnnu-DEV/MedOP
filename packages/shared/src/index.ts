export const roles = [
  'PATIENT',
  'RECEPTIONIST',
  'DOCTOR',
  'QUEUE_MANAGER',
  'ADMIN',
  'AUDITOR',
] as const;
export type Role = (typeof roles)[number];

export const statuses = [
  'WAITING',
  'CALLED',
  'IN_CONSULTATION',
  'COMPLETED',
  'CANCELLED',
  'NO_SHOW',
] as const;
export type TokenStatus = (typeof statuses)[number];

export const eventTypes = [
  'TOKEN_ISSUED',
  'TOKEN_CALLED',
  'CONSULTATION_STARTED',
  'CONSULTATION_COMPLETED',
  'TOKEN_CANCELLED',
  'TOKEN_NO_SHOW',
  'TOKEN_REQUEUED',
  'CORRECTION_RECORDED',
] as const;
export type EventType = (typeof eventTypes)[number];
