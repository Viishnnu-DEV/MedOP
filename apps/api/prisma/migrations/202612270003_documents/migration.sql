CREATE TABLE visit_documents (
  id uuid PRIMARY KEY,
  token_id uuid NOT NULL REFERENCES op_tokens(id) ON DELETE RESTRICT ON UPDATE CASCADE,
  metadata text NOT NULL,
  envelope text NOT NULL,
  created_at timestamptz(3) NOT NULL
);
CREATE INDEX visit_documents_token_id_idx ON visit_documents(token_id);
CREATE TABLE document_entries (
  id uuid PRIMARY KEY,
  document_id uuid NOT NULL REFERENCES visit_documents(id) ON DELETE RESTRICT ON UPDATE CASCADE,
  field integer NOT NULL CHECK(field BETWEEN -1 AND 19),
  envelope text NOT NULL,
  created_at timestamptz(3) NOT NULL,
  UNIQUE(document_id,field)
);
CREATE TRIGGER immutable_doc BEFORE UPDATE OR DELETE ON visit_documents
  FOR EACH ROW EXECUTE FUNCTION immutable_intake();
CREATE TRIGGER immutable_doc_entry BEFORE UPDATE OR DELETE ON document_entries
  FOR EACH ROW EXECUTE FUNCTION immutable_intake();
GRANT SELECT,INSERT ON visit_documents,document_entries TO medichain_runtime;
