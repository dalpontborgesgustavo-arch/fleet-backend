BEGIN;
CREATE TABLE "CivilCrewPlan" (
  "period" TEXT NOT NULL, "start" DATE NOT NULL,
  "service" TEXT NOT NULL CHECK ("service" IN ('SARJETA','MEIO_FIO')),
  "quantity" DECIMAL(16,3) NOT NULL CHECK ("quantity" >= 0),
  "updatedBy" TEXT NOT NULL, "updatedAt" TIMESTAMP(3) NOT NULL,
  PRIMARY KEY ("period","start","service"),
  CHECK (("period"='WEEK' AND EXTRACT(ISODOW FROM "start")=1)
      OR ("period"='MONTH' AND EXTRACT(DAY FROM "start")=1))
);
CREATE TABLE "CivilCrewStoppage" (
  "date" DATE PRIMARY KEY,
  "reason" TEXT NOT NULL CHECK ("reason" IN ('CHUVA','EQUIPAMENTO','MAO_DE_OBRA','OUTROS')),
  "details" TEXT NOT NULL, "updatedBy" TEXT NOT NULL, "updatedAt" TIMESTAMP(3) NOT NULL
);
COMMIT;
