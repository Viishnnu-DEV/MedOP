-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateEnum
CREATE TYPE "Role" AS ENUM ('PATIENT', 'RECEPTIONIST', 'DOCTOR', 'QUEUE_MANAGER', 'ADMIN', 'AUDITOR');

-- CreateEnum
CREATE TYPE "Status" AS ENUM ('WAITING', 'CALLED', 'IN_CONSULTATION', 'COMPLETED', 'CANCELLED', 'NO_SHOW');

-- CreateEnum
CREATE TYPE "EventType" AS ENUM ('TOKEN_ISSUED', 'TOKEN_CALLED', 'CONSULTATION_STARTED', 'CONSULTATION_COMPLETED', 'TOKEN_CANCELLED', 'TOKEN_NO_SHOW', 'TOKEN_REQUEUED', 'CORRECTION_RECORDED');

-- CreateEnum
CREATE TYPE "EventAnchorStatus" AS ENUM ('PENDING', 'ANCHORED', 'FAILED');

-- CreateEnum
CREATE TYPE "AnchorStatus" AS ENUM ('PENDING', 'SUBMITTED', 'CONFIRMED', 'FAILED');

-- CreateTable
CREATE TABLE "hospitals" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "name" TEXT NOT NULL,
    "address" TEXT NOT NULL,
    "is_active" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "hospitals_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "users" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "role" "Role" NOT NULL DEFAULT 'PATIENT',
    "display_name" TEXT NOT NULL,
    "phone" TEXT,
    "email" TEXT,
    "password_hash" TEXT NOT NULL,
    "hospital_id" UUID,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "users_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "departments" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "public_ref" UUID NOT NULL DEFAULT gen_random_uuid(),
    "hospital_id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "service_hours" JSONB NOT NULL DEFAULT '{}',
    "avg_consult_minutes" INTEGER NOT NULL DEFAULT 10,
    "max_tokens_per_day" INTEGER,
    "token_issuance_open" BOOLEAN NOT NULL DEFAULT true,
    "allow_requeue" BOOLEAN NOT NULL DEFAULT false,
    "is_active" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "departments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "doctor_assignments" (
    "user_id" UUID NOT NULL,
    "department_id" UUID NOT NULL,

    CONSTRAINT "doctor_assignments_pkey" PRIMARY KEY ("user_id","department_id")
);

-- CreateTable
CREATE TABLE "department_counters" (
    "department_id" UUID NOT NULL,
    "service_date" DATE NOT NULL,
    "last_number" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "department_counters_pkey" PRIMARY KEY ("department_id","service_date")
);

-- CreateTable
CREATE TABLE "op_tokens" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "token_number" TEXT NOT NULL,
    "sequence" INTEGER NOT NULL,
    "patient_id" UUID NOT NULL,
    "department_id" UUID NOT NULL,
    "hospital_id" UUID NOT NULL,
    "service_date" DATE NOT NULL,
    "status" "Status" NOT NULL DEFAULT 'WAITING',
    "qr_reference_hash" TEXT NOT NULL,
    "qr_expires_at" TIMESTAMPTZ(3) NOT NULL,
    "public_ref" UUID NOT NULL DEFAULT gen_random_uuid(),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "op_tokens_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "queue_events" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "token_id" UUID NOT NULL,
    "actor_id" UUID,
    "event_type" "EventType" NOT NULL,
    "old_status" "Status",
    "new_status" "Status" NOT NULL,
    "reason" TEXT,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "event_hash" TEXT NOT NULL,
    "anchoring_status" "EventAnchorStatus" NOT NULL DEFAULT 'PENDING',
    "batch_id" TEXT,
    "leaf_index" INTEGER,
    "merkle_proof" JSONB,

    CONSTRAINT "queue_events_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "blockchain_anchors" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "batch_id" TEXT NOT NULL,
    "batch_root" TEXT NOT NULL,
    "event_count" INTEGER NOT NULL,
    "transaction_hash" TEXT,
    "network" TEXT NOT NULL,
    "contract_address" TEXT NOT NULL,
    "submitted_at" TIMESTAMPTZ(3),
    "confirmed_at" TIMESTAMPTZ(3),
    "status" "AnchorStatus" NOT NULL DEFAULT 'PENDING',
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "last_error" TEXT,
    "retry_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "blockchain_anchors_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "admin_audit_log" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "actor_id" UUID NOT NULL,
    "action" TEXT NOT NULL,
    "target_type" TEXT NOT NULL,
    "target_id" UUID NOT NULL,
    "details" JSONB NOT NULL DEFAULT '{}',
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "admin_audit_log_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "users_phone_key" ON "users"("phone");

-- CreateIndex
CREATE UNIQUE INDEX "users_email_key" ON "users"("email");

-- CreateIndex
CREATE UNIQUE INDEX "departments_public_ref_key" ON "departments"("public_ref");

-- CreateIndex
CREATE UNIQUE INDEX "departments_hospital_id_code_key" ON "departments"("hospital_id", "code");

-- CreateIndex
CREATE UNIQUE INDEX "departments_id_hospital_id_key" ON "departments"("id", "hospital_id");

-- CreateIndex
CREATE UNIQUE INDEX "op_tokens_qr_reference_hash_key" ON "op_tokens"("qr_reference_hash");

-- CreateIndex
CREATE UNIQUE INDEX "op_tokens_public_ref_key" ON "op_tokens"("public_ref");

-- CreateIndex
CREATE UNIQUE INDEX "op_tokens_hospital_id_department_id_service_date_token_numb_key" ON "op_tokens"("hospital_id", "department_id", "service_date", "token_number");

-- CreateIndex
CREATE UNIQUE INDEX "op_tokens_department_id_service_date_sequence_key" ON "op_tokens"("department_id", "service_date", "sequence");

-- CreateIndex
CREATE INDEX "queue_events_anchoring_status_created_at_id_idx" ON "queue_events"("anchoring_status", "created_at", "id");

-- CreateIndex
CREATE UNIQUE INDEX "queue_events_batch_id_leaf_index_key" ON "queue_events"("batch_id", "leaf_index");

-- CreateIndex
CREATE UNIQUE INDEX "blockchain_anchors_batch_id_key" ON "blockchain_anchors"("batch_id");

-- AddForeignKey
ALTER TABLE "users" ADD CONSTRAINT "users_hospital_id_fkey" FOREIGN KEY ("hospital_id") REFERENCES "hospitals"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "departments" ADD CONSTRAINT "departments_hospital_id_fkey" FOREIGN KEY ("hospital_id") REFERENCES "hospitals"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "doctor_assignments" ADD CONSTRAINT "doctor_assignments_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "doctor_assignments" ADD CONSTRAINT "doctor_assignments_department_id_fkey" FOREIGN KEY ("department_id") REFERENCES "departments"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "department_counters" ADD CONSTRAINT "department_counters_department_id_fkey" FOREIGN KEY ("department_id") REFERENCES "departments"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "op_tokens" ADD CONSTRAINT "op_tokens_patient_id_fkey" FOREIGN KEY ("patient_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "op_tokens" ADD CONSTRAINT "op_tokens_department_id_hospital_id_fkey" FOREIGN KEY ("department_id", "hospital_id") REFERENCES "departments"("id", "hospital_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "queue_events" ADD CONSTRAINT "queue_events_token_id_fkey" FOREIGN KEY ("token_id") REFERENCES "op_tokens"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "queue_events" ADD CONSTRAINT "queue_events_actor_id_fkey" FOREIGN KEY ("actor_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "queue_events" ADD CONSTRAINT "queue_events_batch_id_fkey" FOREIGN KEY ("batch_id") REFERENCES "blockchain_anchors"("batch_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "admin_audit_log" ADD CONSTRAINT "admin_audit_log_actor_id_fkey" FOREIGN KEY ("actor_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
