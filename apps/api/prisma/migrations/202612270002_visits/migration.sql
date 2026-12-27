ALTER TYPE "EventType" ADD VALUE 'ORDER_ADJUSTED';
ALTER TABLE op_tokens ADD COLUMN escalated_at timestamptz(3);
CREATE INDEX waiting_order ON op_tokens(department_id,service_date,escalated_at,sequence) WHERE status='WAITING';
CREATE TABLE visit_entries (
  id uuid PRIMARY KEY,
  token_id uuid NOT NULL REFERENCES op_tokens(id) ON DELETE RESTRICT ON UPDATE CASCADE,
  revision integer NOT NULL CHECK (revision > 0),
  envelope text NOT NULL,
  created_at timestamptz(3) NOT NULL,
  UNIQUE(token_id,revision)
);
CREATE TRIGGER immutable_visit BEFORE UPDATE OR DELETE ON visit_entries
  FOR EACH ROW EXECUTE FUNCTION immutable_intake();
GRANT SELECT,INSERT ON visit_entries TO medichain_runtime;
