CREATE TABLE hospital_patients (
  hospital_id uuid NOT NULL REFERENCES hospitals(id) ON UPDATE CASCADE,
  patient_id uuid NOT NULL REFERENCES users(id) ON UPDATE CASCADE,
  number text NOT NULL DEFAULT ('OP-' || upper(left(replace(gen_random_uuid()::text,'-',''),12))),
  PRIMARY KEY (hospital_id,patient_id),
  UNIQUE (hospital_id,number)
);
INSERT INTO hospital_patients(hospital_id,patient_id)
SELECT DISTINCT hospital_id,patient_id FROM op_tokens WHERE "dependentId" IS NULL;
GRANT SELECT,INSERT ON hospital_patients TO medichain_runtime;
