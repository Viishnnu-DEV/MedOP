DO $$
BEGIN
  EXECUTE format('GRANT USAGE ON SCHEMA %I TO medichain_runtime', current_schema());
END
$$;
