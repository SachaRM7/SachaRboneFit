ALTER TABLE seance_templates ADD COLUMN date_prevue date;
CREATE TABLE dot_grants(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid NOT NULL CONSTRAINT dot_grants_user_id_users_id_fk REFERENCES users(id) ON DELETE CASCADE,
 client text NOT NULL, callback text NOT NULL, scope text NOT NULL, challenge text NOT NULL,
 code_hash text CONSTRAINT dot_grants_code_hash_unique UNIQUE, access_hash text CONSTRAINT dot_grants_access_hash_unique UNIQUE, refresh_hash text CONSTRAINT dot_grants_refresh_hash_unique UNIQUE,
 expires bigint NOT NULL, renew_until bigint NOT NULL, revoked boolean NOT NULL DEFAULT false
);
CREATE TABLE dot_actions(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid NOT NULL CONSTRAINT dot_actions_user_id_users_id_fk REFERENCES users(id) ON DELETE CASCADE,
 grant_id uuid NOT NULL CONSTRAINT dot_actions_grant_id_dot_grants_id_fk REFERENCES dot_grants(id) ON DELETE CASCADE,
 outil text NOT NULL, statut text NOT NULL, cle text, empreinte text, reponse jsonb,
 date timestamp DEFAULT now() NOT NULL,
 CONSTRAINT dot_rejeu UNIQUE(user_id,cle)
);
DO $$ DECLARE r text; BEGIN
ALTER TABLE dot_grants ENABLE ROW LEVEL SECURITY;
ALTER TABLE dot_actions ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON dot_grants,dot_actions FROM PUBLIC;
FOR r IN SELECT rolname FROM pg_roles WHERE rolname IN ('anon','authenticated') LOOP
 EXECUTE format('REVOKE ALL ON dot_grants,dot_actions FROM %I',r);
END LOOP;
END $$;
