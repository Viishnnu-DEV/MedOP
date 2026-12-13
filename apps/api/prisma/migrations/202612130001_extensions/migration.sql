ALTER TYPE "EventType" ADD VALUE 'HOLD_REQUESTED';
ALTER TYPE "EventType" ADD VALUE 'HOLD_APPROVED';
ALTER TYPE "EventType" ADD VALUE 'HOLD_REJECTED';
ALTER TYPE "EventType" ADD VALUE 'PATIENT_ARRIVED';
ALTER TYPE "EventType" ADD VALUE 'OPERATIONS_UPDATED';
ALTER TABLE users ADD COLUMN totp text, ADD COLUMN "totpActive" boolean NOT NULL DEFAULT false, ADD COLUMN "totpStep" integer NOT NULL DEFAULT 0;
ALTER TABLE departments ADD COLUMN paused boolean NOT NULL DEFAULT false, ADD COLUMN bulletin text,
  ADD COLUMN holidays text[] DEFAULT '{}', ADD COLUMN "closedDays" integer[] DEFAULT '{}', ADD COLUMN "supportEnabled" boolean NOT NULL DEFAULT false;
CREATE TABLE "Dependent" (id uuid PRIMARY KEY, "ownerId" uuid NOT NULL REFERENCES users(id),alias text NOT NULL, UNIQUE(id,"ownerId"));
ALTER TABLE op_tokens ADD COLUMN "dependentId" uuid, ADD FOREIGN KEY ("dependentId",patient_id) REFERENCES "Dependent"(id,"ownerId"),
  ADD COLUMN hold text, ADD COLUMN "holdUntil" timestamptz(3), ADD COLUMN arrived boolean NOT NULL DEFAULT false,
  ADD COLUMN assistance boolean NOT NULL DEFAULT false, ADD COLUMN note text, ADD COLUMN rating integer CHECK(rating BETWEEN 1 AND 5),
  ADD COLUMN comment text, ADD COLUMN receipt uuid UNIQUE, ADD COLUMN estimate double precision;
DROP INDEX active_patient_department_date;
CREATE UNIQUE INDEX active_patient_department_date ON op_tokens(patient_id,"dependentId",department_id,service_date) NULLS NOT DISTINCT
  WHERE status IN ('WAITING','CALLED','IN_CONSULTATION');
CREATE TABLE "Notice" (id uuid PRIMARY KEY,"tokenId" uuid NOT NULL REFERENCES op_tokens(id),kind text NOT NULL,"createdAt" timestamptz(3) NOT NULL DEFAULT now());
CREATE INDEX "Notice_tokenId_createdAt_idx" ON "Notice"("tokenId","createdAt");
GRANT SELECT,INSERT ON "Dependent","Notice" TO medichain_runtime;
UPDATE op_tokens SET receipt=gen_random_uuid() WHERE status='COMPLETED';
