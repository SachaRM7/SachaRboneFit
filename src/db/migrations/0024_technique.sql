CREATE TABLE technique_reports(
 id uuid PRIMARY KEY,
 user_id uuid NOT NULL CONSTRAINT technique_reports_user_id_users_id_fk REFERENCES users(id) ON DELETE CASCADE,
 session_id uuid CONSTRAINT technique_reports_session_id_session_logs_id_fk REFERENCES session_logs(id) ON DELETE CASCADE,
 serie_id uuid CONSTRAINT technique_reports_serie_id_set_logs_id_fk REFERENCES set_logs(id) ON DELETE CASCADE,
 mouvement integer NOT NULL,
 version text NOT NULL,
 mesures jsonb NOT NULL,
 partage boolean NOT NULL DEFAULT false,
 applique boolean NOT NULL DEFAULT false,
 created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE technique_reports ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON technique_reports FROM PUBLIC;
DO $$ DECLARE r text; BEGIN
FOR r IN SELECT rolname FROM pg_roles WHERE rolname IN ('anon','authenticated') LOOP
 EXECUTE format('REVOKE ALL ON technique_reports FROM %I',r);
END LOOP;
END $$;
