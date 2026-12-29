-- DropForeignKey
ALTER TABLE "Dependent" DROP CONSTRAINT "Dependent_ownerId_fkey";

-- DropForeignKey
ALTER TABLE "Notice" DROP CONSTRAINT "Notice_tokenId_fkey";

-- DropForeignKey
ALTER TABLE "consent_proofs" DROP CONSTRAINT "consent_proofs_batch_id_fkey";

-- DropForeignKey
ALTER TABLE "consent_proofs" DROP CONSTRAINT "consent_proofs_record_id_fkey";

-- DropForeignKey
ALTER TABLE "consent_records" DROP CONSTRAINT "consent_records_dependent_id_patient_id_fkey";

-- DropForeignKey
ALTER TABLE "consent_records" DROP CONSTRAINT "consent_records_hospital_id_fkey";

-- DropForeignKey
ALTER TABLE "consent_records" DROP CONSTRAINT "consent_records_patient_id_fkey";

-- DropForeignKey
ALTER TABLE "hospital_patients" DROP CONSTRAINT "hospital_patients_hospital_id_fkey";

-- DropForeignKey
ALTER TABLE "hospital_patients" DROP CONSTRAINT "hospital_patients_patient_id_fkey";

-- DropForeignKey
ALTER TABLE "nurse_assignments" DROP CONSTRAINT "nurse_assignments_department_id_fkey";

-- DropForeignKey
ALTER TABLE "nurse_assignments" DROP CONSTRAINT "nurse_assignments_user_id_fkey";

-- DropForeignKey
ALTER TABLE "op_tokens" DROP CONSTRAINT "op_tokens_dependentId_patient_id_fkey";

-- DropIndex
DROP INDEX "consent_pending_order";

-- AddForeignKey
ALTER TABLE "hospital_patients" ADD CONSTRAINT "hospital_patients_hospital_id_fkey" FOREIGN KEY ("hospital_id") REFERENCES "hospitals"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "hospital_patients" ADD CONSTRAINT "hospital_patients_patient_id_fkey" FOREIGN KEY ("patient_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "nurse_assignments" ADD CONSTRAINT "nurse_assignments_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "nurse_assignments" ADD CONSTRAINT "nurse_assignments_department_id_fkey" FOREIGN KEY ("department_id") REFERENCES "departments"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "consent_records" ADD CONSTRAINT "consent_records_patient_id_fkey" FOREIGN KEY ("patient_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "consent_records" ADD CONSTRAINT "consent_records_hospital_id_fkey" FOREIGN KEY ("hospital_id") REFERENCES "hospitals"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "consent_records" ADD CONSTRAINT "consent_records_dependent_id_patient_id_fkey" FOREIGN KEY ("dependent_id", "patient_id") REFERENCES "Dependent"("id", "ownerId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "consent_proofs" ADD CONSTRAINT "consent_proofs_record_id_fkey" FOREIGN KEY ("record_id") REFERENCES "consent_records"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "consent_proofs" ADD CONSTRAINT "consent_proofs_batch_id_fkey" FOREIGN KEY ("batch_id") REFERENCES "blockchain_anchors"("batch_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "op_tokens" ADD CONSTRAINT "op_tokens_dependentId_patient_id_fkey" FOREIGN KEY ("dependentId", "patient_id") REFERENCES "Dependent"("id", "ownerId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Dependent" ADD CONSTRAINT "Dependent_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Notice" ADD CONSTRAINT "Notice_tokenId_fkey" FOREIGN KEY ("tokenId") REFERENCES "op_tokens"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
