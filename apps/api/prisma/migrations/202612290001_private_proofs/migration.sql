ALTER TABLE users ADD COLUMN wallet_tag text UNIQUE;
CREATE TABLE private_commitments (
 id uuid PRIMARY KEY,
 document_id uuid UNIQUE REFERENCES visit_documents(id) ON DELETE RESTRICT ON UPDATE CASCADE,
 entry_id uuid UNIQUE REFERENCES visit_entries(id) ON DELETE RESTRICT ON UPDATE CASCADE,
 envelope text, event_hash text UNIQUE NOT NULL,
 created_at timestamptz(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
 CHECK ((document_id IS NULL) <> (entry_id IS NULL) AND (entry_id IS NULL) = (envelope IS NULL))
);
CREATE TABLE private_proofs (
 record_id uuid PRIMARY KEY REFERENCES private_commitments(id) ON DELETE RESTRICT ON UPDATE CASCADE,
 batch_id text NOT NULL REFERENCES blockchain_anchors(batch_id) ON DELETE RESTRICT ON UPDATE CASCADE,
 leaf_index integer NOT NULL, merkle_proof jsonb NOT NULL, UNIQUE(batch_id,leaf_index)
);
CREATE TRIGGER immutable_private BEFORE UPDATE OR DELETE ON private_commitments FOR EACH ROW EXECUTE FUNCTION immutable_intake();
CREATE TRIGGER immutable_private_proofs BEFORE UPDATE OR DELETE ON private_proofs FOR EACH ROW EXECUTE FUNCTION immutable_intake();
GRANT SELECT,INSERT ON private_commitments,private_proofs TO medichain_runtime;
GRANT SELECT(wallet_tag),UPDATE(wallet_tag) ON users TO medichain_runtime;
