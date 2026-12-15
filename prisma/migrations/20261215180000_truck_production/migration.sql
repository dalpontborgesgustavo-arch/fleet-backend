BEGIN;
CREATE TABLE "TruckProduction" (
  "vehicleId" TEXT NOT NULL REFERENCES "Vehicle"("id") ON UPDATE CASCADE ON DELETE RESTRICT,
  "period" TEXT NOT NULL,
  "start" DATE NOT NULL,
  "quantity" INTEGER NOT NULL CHECK ("quantity" >= 0),
  "justification" TEXT,
  "updatedBy" TEXT NOT NULL,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  PRIMARY KEY ("vehicleId", "period", "start"),
  CHECK (("period" = 'DAY' AND "justification" IS NULL)
      OR ("period" = 'WEEK' AND EXTRACT(ISODOW FROM "start") = 1)
      OR ("period" = 'MONTH' AND EXTRACT(DAY FROM "start") = 1)),
  CHECK ("justification" IS NULL OR length(trim("justification")) BETWEEN 1 AND 500)
);
CREATE INDEX "TruckProduction_start_idx" ON "TruckProduction"("start");
COMMIT;
