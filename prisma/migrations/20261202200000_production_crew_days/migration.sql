BEGIN;
ALTER TABLE "AsphaltProductionDay" ADD COLUMN "adjustedTon" DECIMAL(16,3)
  CHECK ("adjustedTon" IS NULL OR ("plantKey" = 'ICARA' AND "adjustedTon" >= 0));
CREATE TABLE "CivilCrewDay" (
  "id" TEXT PRIMARY KEY, "date" DATE NOT NULL,
  "service" TEXT NOT NULL CHECK ("service" IN ('SARJETA','MEIO_FIO')),
  "workKey" TEXT NOT NULL, "workName" TEXT NOT NULL, "municipality" TEXT,
  "quantity" DECIMAL(16,3) NOT NULL CHECK ("quantity" >= 0),
  "updatedBy" TEXT NOT NULL, "updatedAt" TIMESTAMP(3) NOT NULL
);
CREATE UNIQUE INDEX "CivilCrewDay_date_service_workKey_key" ON "CivilCrewDay"("date","service","workKey");
COMMIT;
