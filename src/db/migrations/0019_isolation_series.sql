-- Ces quatre tables ne sont consultées que par les services Drizzle.
-- Aucun client PostgREST n'a besoin d'accès direct, même authentifié.
DO $$
DECLARE
  relation regclass;
  profil text;
BEGIN
  FOREACH relation IN ARRAY ARRAY[
    'public.instance_reglages'::regclass, 'public.reglages_personnels'::regclass,
    'public.notes_exercice'::regclass, 'public.set_log_revisions'::regclass
  ] LOOP
    EXECUTE format('ALTER TABLE %s ENABLE ROW LEVEL SECURITY', relation);
    EXECUTE format('REVOKE ALL ON %s FROM PUBLIC', relation);
    FOR profil IN SELECT rolname FROM pg_roles WHERE rolname IN ('anon', 'authenticated') LOOP
      EXECUTE format('REVOKE ALL ON %s FROM %I', relation, profil);
    END LOOP;
  END LOOP;
END $$;
