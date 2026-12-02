BEGIN;
SET LOCAL lock_timeout = '3s';
SET LOCAL statement_timeout = '45s';

ALTER TABLE "UsinaMaterialReceiptFact"
  DROP CONSTRAINT "UsinaMaterialReceiptFact_aggregate_check",
  ADD CONSTRAINT "UsinaMaterialReceiptFact_aggregate_check" CHECK (
    "dataset" <> 'AGGREGATE_RECEIPTS' OR (
      "materialClass" = 'BRITADO' AND "movementType" = 'ENTRY' AND
      "sourceLineId" IS NOT NULL AND "sourceStatus" = 'F' AND (
        "sourceFreightTypeId" IN (2062, 2262, 2364, 2568, 2677) OR (
          "sourceFreightTypeId" IN (4556, 4557) AND
          "companyId" = 'JR_CONSTRUCOES' AND "unitId" = 'USINA_ASFALTO_ICARA' AND
          "aethosCompanyId" = 1 AND "supplierId" = 3092 AND
          "aethosMaterialId" IN (17610, 17788, 17684, 17805, 17806) AND
          "quantityUnit" IN ('TN', 'T', 'TON', 'TONELADA', 'TONELADAS') AND
          "quantityTon" = "quantityOriginal"
        ) IS TRUE
      )
    )
  );
COMMENT ON CONSTRAINT "UsinaMaterialReceiptFact_aggregate_check" ON "UsinaMaterialReceiptFact"
  IS 'Preserva as rotas historicas; 4556/4557 somente para os agregados nativos em toneladas da Pedra Forte para a Usina de Icara.';
COMMIT;
