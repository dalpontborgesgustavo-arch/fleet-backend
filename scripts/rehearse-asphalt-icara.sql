\set ON_ERROR_STOP on
-- Replay the actual tables and constraints only in this session's schema.
SET search_path = pg_temp;
CREATE TEMP TABLE "User" ("id" TEXT PRIMARY KEY);
CREATE TEMP TABLE "ProductionControlLine" ("id" TEXT PRIMARY KEY);
CREATE TEMP TABLE "UsinaAsphaltTeam" ("id" TEXT PRIMARY KEY);
CREATE TEMP TABLE "UsinaProductionFact" ("id" TEXT PRIMARY KEY);
\ir ../prisma/migrations/20261123160000_asphalt_production_day/migration.sql
\ir ../prisma/migrations/20261202200000_production_crew_days/migration.sql
INSERT INTO "UsinaAsphaltTeam" VALUES ('team');
INSERT INTO "ProductionControlLine" VALUES ('571'), ('532'), ('574');
INSERT INTO "AsphaltProductionDay"
  ("id","workKey","lineId","teamId","date","plannedTon","plantKey","plantName","externalTon","productionBy")
VALUES ('existing','571','571','team','2026-12-06',15,'EXT:TEST','Test',12.5,'fixture');

\ir ../prisma/migrations/20261215184000_fix_asphalt_icara_external_ton/migration.sql

-- Same week, including a manual work, explicit zero, and a pending scale reading.
INSERT INTO "AsphaltProductionDay"
  ("id","workKey","lineId","manualWorkName","teamId","date","plannedTon",
   "adjustedTon","reason","details","productionBy")
SELECT d::text, coalesce(work,'MANUAL:TEST'), work, CASE WHEN work IS NULL THEN 'Test' END,
       'team', DATE '2026-12-01'+(d-1), planned, actual,
       CASE WHEN actual=0 THEN 'Chuva' END, CASE WHEN actual=0 THEN 'Chuva na obra' END, 'fixture'
FROM (VALUES (7,'571',360,125.2), (8,'532',300,266.60), (9,'532',0,0),
             (10,'532',300,328), (11,'574',150,80.25), (12,'574',150,242.17),
             (13,NULL,60,60.66), (14,'571',100,NULL)) AS cases(d,work,planned,actual);

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM "AsphaltProductionDay" WHERE "id"='existing' AND "externalTon"=12.5)
    THEN RAISE EXCEPTION 'Existing external quantity changed'; END IF;
  UPDATE "AsphaltProductionDay" SET "externalTon"=0 WHERE "id"='existing';
  UPDATE "AsphaltProductionDay" SET "externalTon"=NULL WHERE "id"='existing';
  BEGIN
    UPDATE "AsphaltProductionDay" SET "externalTon"=0 WHERE "id"='7';
    RAISE EXCEPTION 'Accepted external quantity for Icara';
  EXCEPTION WHEN check_violation THEN NULL; END;
  BEGIN
    UPDATE "AsphaltProductionDay" SET "externalTon"=-1 WHERE "id"='existing';
    RAISE EXCEPTION 'Accepted negative external quantity';
  EXCEPTION WHEN check_violation THEN NULL; END;
  BEGIN
    UPDATE "AsphaltProductionDay" SET "adjustedTon"=2 WHERE "id"='existing';
    RAISE EXCEPTION 'Accepted a scale adjustment for an external plant';
  EXCEPTION WHEN check_violation THEN NULL; END;
  BEGIN
    UPDATE "AsphaltProductionDay" SET "adjustedTon"=-1 WHERE "id"='14';
    RAISE EXCEPTION 'Accepted negative adjustment';
  EXCEPTION WHEN check_violation THEN NULL; END;
END $$;
