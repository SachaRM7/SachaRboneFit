CREATE TABLE street_profiles (
 user_id uuid PRIMARY KEY CONSTRAINT street_profiles_user_id_users_id_fk REFERENCES users(id) ON DELETE CASCADE,
 preferences jsonb NOT NULL DEFAULT '{}'::jsonb,
 stage integer NOT NULL DEFAULT 0, stage_at timestamptz,
 decisions jsonb NOT NULL DEFAULT '[]'::jsonb
);
ALTER TABLE street_profiles ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON street_profiles FROM PUBLIC;
DO $$ DECLARE r text; BEGIN
FOR r IN SELECT rolname FROM pg_roles WHERE rolname IN ('anon','authenticated') LOOP
 EXECUTE format('REVOKE ALL ON street_profiles FROM %I',r);
END LOOP;
END $$;
ALTER TABLE session_logs ADD COLUMN street jsonb;
ALTER TABLE set_logs ADD COLUMN retour jsonb;
ALTER TABLE session_plan_items ADD COLUMN cible_street text;
ALTER TABLE daily_states ADD COLUMN nutrition jsonb;
