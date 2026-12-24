export const roles = [
  'PATIENT',
  'RECEPTIONIST',
  'DOCTOR',
  'NURSE',
  'QUEUE_MANAGER',
  'ADMIN',
  'AUDITOR',
] as const;
export type Role = (typeof roles)[number];
export const consentPurposes = [
  'INTAKE',
  'CARE_TEAM',
  'DOCUMENTS',
  'EXTRACTION',
] as const;
export type ConsentPurpose = (typeof consentPurposes)[number];
export const consentPolicy = 1;
export type ConsentDecision = {
  purpose: ConsentPurpose;
  granted: boolean;
  policy: number;
  revision: number;
  recordedAt: string;
};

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
  'HOLD_REQUESTED',
  'HOLD_APPROVED',
  'HOLD_REJECTED',
  'PATIENT_ARRIVED',
  'OPERATIONS_UPDATED',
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
export const announcements = [
  'Delay: 10 minutes',
  'Delay: 20 minutes',
  'Delay: 30 minutes',
  'Please check the display',
  'Service resumed',
] as const;
export const notes = [
  'At reception',
  'Awaiting paperwork',
  'Paperwork ready',
  'Returned to desk',
] as const;
export const comments = [
  'Clear instructions',
  'Easy check-in',
  'Long wait',
  'More updates please',
  'Helpful staff',
] as const;
