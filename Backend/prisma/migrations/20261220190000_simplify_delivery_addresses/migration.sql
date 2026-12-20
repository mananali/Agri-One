ALTER TABLE "DeliveryAddress"
ADD COLUMN "shopName" TEXT NOT NULL DEFAULT '';

UPDATE "DeliveryAddress"
SET "shopName" = "recipientName"
WHERE "shopName" = '';

ALTER TABLE "DeliveryAddress"
ALTER COLUMN "recipientName" DROP NOT NULL,
ALTER COLUMN "address" DROP NOT NULL;
