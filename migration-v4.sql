BEGIN;

ALTER TABLE "Order"
  ALTER COLUMN "createdAt" TYPE TIMESTAMPTZ(3)
  USING "createdAt" AT TIME ZONE 'Asia/Jakarta';

ALTER TABLE "OperationalExpense"
  ALTER COLUMN "date" TYPE DATE
  USING "date"::date;

ALTER TABLE "DailyClosing"
  ALTER COLUMN "date" TYPE DATE
  USING "date"::date;

COMMIT;
