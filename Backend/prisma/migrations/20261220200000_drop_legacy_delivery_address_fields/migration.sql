DROP INDEX IF EXISTS "DeliveryAddress_organizationId_isDefault_idx";

ALTER TABLE "DeliveryAddress"
DROP COLUMN "label",
DROP COLUMN "recipientName",
DROP COLUMN "address",
DROP COLUMN "isDefault";

CREATE INDEX "DeliveryAddress_organizationId_updatedAt_idx"
ON "DeliveryAddress"("organizationId", "updatedAt");
