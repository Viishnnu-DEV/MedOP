ALTER TABLE users ADD CONSTRAINT contact_required CHECK (phone IS NOT NULL OR email IS NOT NULL);
CREATE UNIQUE INDEX active_patient_department_date
  ON op_tokens(patient_id, department_id, service_date)
  WHERE status IN ('WAITING','CALLED','IN_CONSULTATION');

CREATE FUNCTION protect_queue_event() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE bookkeeping text[] := ARRAY['anchoring_status','batch_id','leaf_index','merkle_proof'];
BEGIN
  IF TG_OP = 'DELETE' OR (to_jsonb(NEW) - bookkeeping) IS DISTINCT FROM (to_jsonb(OLD) - bookkeeping) THEN
    RAISE EXCEPTION 'Queue event history is immutable';
  END IF;
  RETURN NEW;
END
$$;
CREATE TRIGGER immutable_queue_event BEFORE UPDATE OR DELETE ON queue_events
FOR EACH ROW EXECUTE FUNCTION protect_queue_event();
