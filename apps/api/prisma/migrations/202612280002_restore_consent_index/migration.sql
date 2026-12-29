-- Re-create the consent ordering index that the schema-sync migration removed.
CREATE INDEX "consent_pending_order" ON "consent_records"("created_at", "id");
