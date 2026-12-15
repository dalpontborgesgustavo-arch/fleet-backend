BEGIN;
SET LOCAL lock_timeout = '3s';
SET LOCAL statement_timeout = '15s';

-- Içara usa a balança ou adjustedTon. A origem só restringe externalTon
-- quando há tonelagem externa; o valor zero continua sendo um lançamento.
ALTER TABLE "AsphaltProductionDay"
  DROP CONSTRAINT "AsphaltProductionDay_check1",
  ADD CONSTRAINT "AsphaltProductionDay_externalTon_origin_check"
    CHECK ("externalTon" IS NULL OR ("plantKey" <> 'ICARA' AND "externalTon" >= 0));

COMMIT;
