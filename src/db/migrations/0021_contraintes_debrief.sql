-- Réconcilier la migration 0014 et Drizzle sans reconstruire les données.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = 'session_debriefs'::regclass
             AND conname = 'session_debriefs_user_id_fkey') THEN
    ALTER TABLE session_debriefs RENAME CONSTRAINT session_debriefs_user_id_fkey
      TO session_debriefs_user_id_users_id_fk;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = 'session_debriefs'::regclass
             AND conname = 'session_debriefs_session_log_id_fkey') THEN
    ALTER TABLE session_debriefs RENAME CONSTRAINT session_debriefs_session_log_id_fkey
      TO session_debriefs_session_log_id_session_logs_id_fk;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = 'session_debriefs'::regclass
                 AND conname = 'session_debrief_unique') THEN
    ALTER TABLE session_debriefs ADD CONSTRAINT session_debrief_unique UNIQUE USING INDEX session_debrief_unique;
  END IF;
END $$;
