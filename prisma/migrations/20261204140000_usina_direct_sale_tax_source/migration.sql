-- Separate fiscal evidence from the weighing revenue used as plant turnover.
CREATE TABLE "UsinaDirectSaleTaxSource" (
  "companyId" TEXT NOT NULL, "unitId" TEXT NOT NULL, "competence" DATE NOT NULL,
  "kind" TEXT NOT NULL CHECK ("kind" IN ('INVOICES_CLOSED','REOPENED')),
  "asOf" TIMESTAMPTZ NOT NULL, "base" NUMERIC(20,6) NOT NULL CHECK ("base" >= 0),
  "itemCount" INTEGER NOT NULL CHECK ("itemCount" >= 0),
  "reference" TEXT NOT NULL, "evidence" JSONB NOT NULL,
  PRIMARY KEY ("companyId","unitId","competence","kind","asOf")
);
