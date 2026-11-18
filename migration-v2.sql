ALTER TABLE "Order"
  ADD COLUMN IF NOT EXISTS "trackingToken" TEXT;

UPDATE "Order"
SET "trackingToken" = md5(random()::text || clock_timestamp()::text)
WHERE "trackingToken" IS NULL;

ALTER TABLE "Order"
  ALTER COLUMN "trackingToken" SET NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS "Order_trackingToken_key"
  ON "Order"("trackingToken");

CREATE TABLE IF NOT EXISTS "CheckoutIdempotency" (
  "key" TEXT PRIMARY KEY,
  "orderId" TEXT NOT NULL UNIQUE,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "CheckoutIdempotency_orderId_fkey"
    FOREIGN KEY ("orderId") REFERENCES "Order"("id")
    ON DELETE CASCADE ON UPDATE CASCADE
);

ALTER TABLE "OperationalExpense"
  ADD COLUMN IF NOT EXISTS "description" TEXT;
