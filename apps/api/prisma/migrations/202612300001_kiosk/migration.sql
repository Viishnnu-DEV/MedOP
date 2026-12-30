CREATE TABLE hospital_cards (
 id uuid PRIMARY KEY, hospital_id uuid NOT NULL REFERENCES hospitals(id),
 code text UNIQUE NOT NULL, lookup text UNIQUE NOT NULL,
 envelope text NOT NULL, created_at timestamptz(3) NOT NULL
);
CREATE TABLE kiosk_drafts (
 id uuid PRIMARY KEY, card_id uuid NOT NULL REFERENCES hospital_cards(id),
 token_id uuid UNIQUE REFERENCES op_tokens(id), session text UNIQUE,
 revision integer NOT NULL DEFAULT 0, envelope text NOT NULL,
 created_at timestamptz(3) NOT NULL, expires_at timestamptz(3) NOT NULL
);
CREATE INDEX kiosk_drafts_expires_at_idx ON kiosk_drafts(expires_at);
CREATE TABLE verified_records (
 entry_id uuid PRIMARY KEY REFERENCES visit_entries(id), card_id uuid NOT NULL REFERENCES hospital_cards(id),
 version integer NOT NULL CHECK(version>0)
);
CREATE INDEX verified_records_card_id_idx ON verified_records(card_id);
CREATE TRIGGER immutable_verified BEFORE UPDATE OR DELETE ON verified_records
 FOR EACH ROW EXECUTE FUNCTION immutable_intake();
GRANT SELECT,INSERT ON hospital_cards,verified_records TO medichain_runtime;
GRANT SELECT,INSERT,UPDATE,DELETE ON kiosk_drafts TO medichain_runtime;
