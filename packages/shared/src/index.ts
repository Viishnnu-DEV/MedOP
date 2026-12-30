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
export const ayushSystems = [
  'Ayurveda',
  'Yoga & Naturopathy',
  'Unani',
  'Siddha',
  'Sowa-Rigpa',
  'Homoeopathy',
] as const;
export const ayushLabels = {
  system: 'AYUSH system',
  practices: 'Practices or therapies',
  products: 'Products or preparations',
  duration: 'Duration of use',
};
export type VisitExchange = {
  tokenNumber: string;
  status: TokenStatus;
  revision: number;
  canEnter: boolean;
  abha: string | null;
  items: VisitItem[];
  assessment?: string;
  followUp?: string;
};
export const documentKinds = [
  'Prescription',
  'Lab report',
  'Discharge summary',
] as const;
export type DocumentKind = (typeof documentKinds)[number];
export const documentLimit = 2 * 1024 * 1024;
export type DocumentField = {
  label: string;
  value: string | null;
  confidence: number | null;
  region: [number, number, number, number];
  original?: string;
  verified?: boolean;
};
export type DocumentList = {
  extractionAllowed: boolean;
  files: { id: string; kind: DocumentKind; createdAt: string }[];
};
export type DocumentView = {
  preview: string;
  fields: DocumentField[] | null;
  canVerify: boolean;
};
// Demo entry bounds, not clinical reference intervals.
export const vitalFields = [
  ['systolic', 'Systolic BP', 'mmHg', 20, 350, 1],
  ['diastolic', 'Diastolic BP', 'mmHg', 10, 250, 1],
  ['pulse', 'Pulse', 'bpm', 1, 350, 1],
  ['oxygen', 'SpO₂', '%', 0, 100, 1],
  ['temperature', 'Temperature', '°C', 20, 50, 0.1],
  ['respiration', 'Respiratory rate', 'breaths/min', 1, 120, 1],
  ['glucose', 'Blood sugar', 'mg/dL', 1, 1500, 1],
] as const;
export type VisitItem = {
  key: string;
  label: string;
  value: string;
  source: 'Patient Reported' | 'Hospital Record' | 'Doctor Verified';
  original: string;
  unit: string;
  flagged: boolean;
  acknowledged: boolean;
};
export type VisitView = {
  profile?: { name: string; age: number };
  formState?: 'pending' | 'protected';
  revision: number;
  status: TokenStatus;
  escalated: boolean;
  canMove: boolean;
  items: VisitItem[];
  history: { at: string; action: string; detail: string }[];
  assessment?: string;
  followUp?: string;
};
export const screeningQuestions = [
  'Chest pain now?',
  'Sudden face drooping?',
  'Sudden arm weakness?',
  'Sudden trouble speaking?',
  'Severe difficulty breathing now?',
] as const;
export const intakeQuestions = [
  ...screeningQuestions,
  'Where is the discomfort?',
  'How strong is the pain?',
  'What brings you here today?',
  'Any relevant history?',
  'Which medicines do you take?',
  'Any allergies?',
] as const;
export const bodyAreas = [
  'Head',
  'Chest',
  'Abdomen',
  'Arms',
  'Legs',
  'Other',
  'None',
] as const;
// Ask the main problem before area and pain while retaining earlier question IDs.
export const simpleSteps = [0, 1, 2, 3, 4, 7, 5, 6, 8, 9, 10] as const;
export * from './clinic';
export * from './symptoms';
export type IntakeProgress = {
  step: number;
  warning: boolean;
  tokenNumber: string;
};
export type StaffAlert = {
  departmentId: string;
  id: string;
  tokenNumber: string;
  department: string;
  question: string;
  version: number;
  raisedAt: string;
  seconds: number;
  reminders: number;
  acknowledgedAt: string | null;
};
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
  'ORDER_ADJUSTED',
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
