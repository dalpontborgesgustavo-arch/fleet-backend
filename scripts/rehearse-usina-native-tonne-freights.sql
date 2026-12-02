\set ON_ERROR_STOP on
CREATE TEMP TABLE "UsinaMaterialReceiptFact" (
  "dataset" text DEFAULT 'AGGREGATE_RECEIPTS', "materialClass" text DEFAULT 'BRITADO',
  "movementType" text DEFAULT 'ENTRY', "sourceLineId" text DEFAULT '123', "sourceStatus" text DEFAULT 'F',
  "sourceFreightTypeId" int, "companyId" text DEFAULT 'JR_CONSTRUCOES', "unitId" text DEFAULT 'USINA_ASFALTO_ICARA',
  "aethosCompanyId" int DEFAULT 1, "supplierId" int DEFAULT 3092, "aethosMaterialId" int DEFAULT 17610,
  "quantityUnit" text DEFAULT 'TN', "quantityTon" numeric DEFAULT 4.39, "quantityOriginal" numeric DEFAULT 4.39,
  CONSTRAINT "UsinaMaterialReceiptFact_aggregate_check" CHECK ("sourceFreightTypeId" IN (2062,2262,2364,2568,2677))
);
INSERT INTO "UsinaMaterialReceiptFact" ("sourceFreightTypeId","aethosMaterialId","quantityUnit") VALUES (2568,968,'M3');
\ir ../prisma/migrations/20261202160000_allow_usina_native_tonne_freights/migration.sql
INSERT INTO "UsinaMaterialReceiptFact" ("sourceFreightTypeId") VALUES (4556),(4557);
DO $$
BEGIN
  BEGIN
    UPDATE "UsinaMaterialReceiptFact" SET "supplierId" = NULL WHERE "sourceFreightTypeId" = 4556;
    RAISE EXCEPTION 'accepted missing supplier';
  EXCEPTION WHEN check_violation THEN NULL; END;
  BEGIN
    UPDATE "UsinaMaterialReceiptFact" SET "quantityUnit" = 'M3' WHERE "sourceFreightTypeId" = 4557;
    RAISE EXCEPTION 'accepted wrong unit';
  EXCEPTION WHEN check_violation THEN NULL; END;
  BEGIN
    INSERT INTO "UsinaMaterialReceiptFact" ("sourceFreightTypeId") VALUES (4558);
    RAISE EXCEPTION 'accepted unrelated route';
  EXCEPTION WHEN check_violation THEN NULL; END;
  BEGIN
    UPDATE "UsinaMaterialReceiptFact" SET "aethosMaterialId" = 968 WHERE "sourceFreightTypeId" = 4557;
    RAISE EXCEPTION 'accepted legacy material on new route';
  EXCEPTION WHEN check_violation THEN NULL; END;
END $$;
