-- L’activation de Street sur un compte ne doit pas étendre le catalogue
-- de calibration des autres salles. Les fiches Fit existantes restent intactes.
ALTER TABLE exercises ADD COLUMN origine_street integer;
