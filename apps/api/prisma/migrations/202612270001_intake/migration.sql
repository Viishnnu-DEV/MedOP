CREATE TABLE intake_answers (
  id uuid PRIMARY KEY,
  token_id uuid NOT NULL REFERENCES op_tokens(id) ON DELETE RESTRICT ON UPDATE CASCADE,
  step integer NOT NULL CHECK (step >= 0),
  envelope text NOT NULL,
  created_at timestamptz(3) NOT NULL,
  UNIQUE(token_id, step)
);
CREATE TABLE intake_acknowledgements (
  answer_id uuid PRIMARY KEY REFERENCES intake_answers(id) ON DELETE RESTRICT ON UPDATE CASCADE,
  envelope text NOT NULL,
  created_at timestamptz(3) NOT NULL
);
CREATE FUNCTION immutable_intake() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'Intake history is immutable';
END $$;
CREATE TRIGGER protect_answers BEFORE UPDATE OR DELETE ON intake_answers
  FOR EACH ROW EXECUTE FUNCTION immutable_intake();
CREATE TRIGGER protect_ack BEFORE UPDATE OR DELETE ON intake_acknowledgements
  FOR EACH ROW EXECUTE FUNCTION immutable_intake();
GRANT SELECT,INSERT ON intake_answers,intake_acknowledgements TO medichain_runtime;
