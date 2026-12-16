-- NULL pour toutes les prescriptions et séries classiques existantes.
ALTER TABLE exercises ADD COLUMN format_effort text;
ALTER TABLE set_logs ADD COLUMN mesure jsonb,
  ALTER COLUMN reps_effectuees DROP NOT NULL, ALTER COLUMN charge DROP NOT NULL,
  ADD CONSTRAINT serie_un_seul_format CHECK (
    (mesure IS NULL AND reps_effectuees IS NOT NULL AND charge IS NOT NULL)
    OR (mesure IS NOT NULL AND jsonb_typeof(mesure) = 'object'
      AND reps_effectuees IS NULL AND charge IS NULL)
  );
