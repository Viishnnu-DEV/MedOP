CREATE TABLE consent_proofs (
  record_id uuid PRIMARY KEY REFERENCES consent_records(id) ON UPDATE CASCADE,
  batch_id text NOT NULL REFERENCES blockchain_anchors(batch_id) ON UPDATE CASCADE,
  leaf_index integer NOT NULL CHECK(leaf_index >= 0),
  merkle_proof jsonb NOT NULL CHECK(jsonb_typeof(merkle_proof)='array'),
  UNIQUE(batch_id, leaf_index)
);
CREATE TRIGGER immutable_consent_proof BEFORE UPDATE OR DELETE ON consent_proofs
  FOR EACH ROW EXECUTE FUNCTION protect_consent_record();
CREATE INDEX consent_pending_order ON consent_records(created_at,id);
GRANT SELECT,INSERT ON consent_proofs TO medichain_runtime;
