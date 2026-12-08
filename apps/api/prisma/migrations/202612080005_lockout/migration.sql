CREATE TABLE login_backoff (
  login_key text PRIMARY KEY,
  failures integer NOT NULL DEFAULT 0,
  retry_at timestamptz(3) NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON login_backoff TO medichain_runtime;
