ALTER TYPE "Role" ADD VALUE 'NURSE';
CREATE TABLE nurse_assignments (
  user_id uuid NOT NULL REFERENCES users(id) ON UPDATE CASCADE,
  department_id uuid NOT NULL REFERENCES departments(id) ON UPDATE CASCADE,
  PRIMARY KEY (user_id, department_id)
);
GRANT SELECT, INSERT, DELETE ON nurse_assignments TO medichain_runtime;

CREATE TABLE consent_records (
  id uuid PRIMARY KEY,
  patient_id uuid NOT NULL REFERENCES users(id) ON UPDATE CASCADE,
  hospital_id uuid NOT NULL REFERENCES hospitals(id) ON UPDATE CASCADE,
  dependent_id uuid,
  revision integer NOT NULL CHECK (revision > 0),
  version integer NOT NULL DEFAULT 2 CHECK (version = 2),
  envelope text NOT NULL,
  event_hash text NOT NULL UNIQUE,
  created_at timestamptz(3) NOT NULL,
  FOREIGN KEY (dependent_id, patient_id) REFERENCES "Dependent"(id,"ownerId") ON UPDATE CASCADE
);
CREATE UNIQUE INDEX consent_scope_revision
  ON consent_records(patient_id,hospital_id,dependent_id,revision) NULLS NOT DISTINCT;
CREATE FUNCTION protect_consent_record() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'Consent decisions are immutable';
END $$;
CREATE TRIGGER immutable_consent BEFORE UPDATE OR DELETE ON consent_records
  FOR EACH ROW EXECUTE FUNCTION protect_consent_record();
GRANT SELECT, INSERT ON consent_records TO medichain_runtime;
