-- Append-only inventory ledger, recipe mapping, and decimal stock quantities.
-- Run: psql -U postgres -d sipenyet -f migration-v3.sql

BEGIN;

ALTER TABLE "Ingredient"
  ALTER COLUMN "quantity" TYPE NUMERIC(14,3) USING "quantity"::NUMERIC(14,3),
  ALTER COLUMN "minimum" TYPE NUMERIC(14,3) USING "minimum"::NUMERIC(14,3);

ALTER TABLE "InventoryTransaction"
  ALTER COLUMN "quantity" TYPE NUMERIC(14,3) USING "quantity"::NUMERIC(14,3),
  ADD COLUMN IF NOT EXISTS "balanceAfter" NUMERIC(14,3),
  ADD COLUMN IF NOT EXISTS "type" TEXT NOT NULL DEFAULT 'PENYESUAIAN',
  ADD COLUMN IF NOT EXISTS "orderId" TEXT,
  ADD COLUMN IF NOT EXISTS "createdBy" TEXT;

CREATE TABLE IF NOT EXISTS "MenuIngredient" (
  "id" TEXT PRIMARY KEY,
  "menuId" TEXT NOT NULL,
  "ingredientId" TEXT NOT NULL,
  "quantity" NUMERIC(14,3) NOT NULL CHECK ("quantity" > 0),
  CONSTRAINT "MenuIngredient_menuId_fkey"
    FOREIGN KEY ("menuId") REFERENCES "Menu"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "MenuIngredient_ingredientId_fkey"
    FOREIGN KEY ("ingredientId") REFERENCES "Ingredient"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "MenuIngredient_menuId_ingredientId_key" UNIQUE ("menuId", "ingredientId")
);

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'InventoryTransaction_orderId_fkey'
  ) THEN
    ALTER TABLE "InventoryTransaction"
      ADD CONSTRAINT "InventoryTransaction_orderId_fkey"
      FOREIGN KEY ("orderId") REFERENCES "Order"("id")
      ON DELETE RESTRICT ON UPDATE RESTRICT;
  END IF;
END;
$$;

WITH opening_balances AS (
  SELECT
    i."id",
    i."quantity" - COALESCE(SUM(t."quantity"), 0) AS "quantity",
    COALESCE(MIN(t."createdAt") - INTERVAL '1 millisecond', TIMESTAMP '1970-01-01') AS "createdAt"
  FROM "Ingredient" i
  LEFT JOIN "InventoryTransaction" t ON t."ingredientId" = i."id"
  GROUP BY i."id", i."quantity"
)
INSERT INTO "InventoryTransaction"
  ("id", "ingredientId", "quantity", "balanceAfter", "type", "note", "createdAt")
SELECT
  'opening-' || md5(ob."id"),
  ob."id",
  ob."quantity",
  ob."quantity",
  'STOK_AWAL',
  'Saldo awal saat migrasi ledger persediaan',
  ob."createdAt"
FROM opening_balances ob
WHERE ob."quantity" <> 0
  AND NOT EXISTS (
    SELECT 1
    FROM "InventoryTransaction" existing
    WHERE existing."ingredientId" = ob."id"
      AND existing."type" = 'STOK_AWAL'
  );

CREATE INDEX IF NOT EXISTS "InventoryTransaction_ingredientId_createdAt_idx"
  ON "InventoryTransaction"("ingredientId", "createdAt" DESC);
CREATE INDEX IF NOT EXISTS "InventoryTransaction_createdAt_idx"
  ON "InventoryTransaction"("createdAt");
CREATE INDEX IF NOT EXISTS "InventoryTransaction_orderId_idx"
  ON "InventoryTransaction"("orderId");
CREATE INDEX IF NOT EXISTS "PaymentTransaction_expiresAt_idx"
  ON "PaymentTransaction"("expiresAt");

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'InventoryTransaction_type_check'
  ) THEN
    ALTER TABLE "InventoryTransaction"
      ADD CONSTRAINT "InventoryTransaction_type_check"
      CHECK ("type" IN (
        'STOK_AWAL','STOK_MASUK','PEMAKAIAN_MANUAL','TERBUANG','OPNAME',
        'PEMAKAIAN_PESANAN','PEMBATALAN_PESANAN','PENYESUAIAN'
      ));
  END IF;
END;
$$;

CREATE OR REPLACE FUNCTION prevent_inventory_transaction_mutation()
RETURNS TRIGGER AS $$
BEGIN
  RAISE EXCEPTION 'Inventory history is append-only; record a compensating transaction instead';
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS "InventoryTransaction_append_only" ON "InventoryTransaction";
CREATE TRIGGER "InventoryTransaction_append_only"
  BEFORE UPDATE OR DELETE ON "InventoryTransaction"
  FOR EACH ROW EXECUTE FUNCTION prevent_inventory_transaction_mutation();

COMMIT;
