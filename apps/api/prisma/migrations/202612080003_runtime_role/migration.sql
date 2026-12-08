-- Grant membership in this non-login group to a separate application login.
DO $$
BEGIN
  IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'medichain_runtime') THEN
    CREATE ROLE medichain_runtime NOLOGIN;
  END IF;
END $$;
GRANT USAGE ON SCHEMA public TO medichain_runtime;
GRANT SELECT, INSERT, UPDATE ON hospitals, departments, users, department_counters,
  op_tokens, blockchain_anchors TO medichain_runtime;
GRANT SELECT, INSERT, DELETE ON doctor_assignments TO medichain_runtime;
GRANT SELECT, INSERT ON queue_events, admin_audit_log TO medichain_runtime;
GRANT UPDATE (anchoring_status, batch_id, leaf_index, merkle_proof) ON queue_events TO medichain_runtime;
