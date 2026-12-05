CREATE TABLE "RetailerCartItem" (
  "id" TEXT NOT NULL,
  "organizationId" TEXT NOT NULL,
  "offerId" TEXT NOT NULL,
  "quantity" INTEGER NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "RetailerCartItem_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "RetailerCartItem_organizationId_offerId_key"
  ON "RetailerCartItem"("organizationId", "offerId");
CREATE INDEX "RetailerCartItem_organizationId_updatedAt_idx"
  ON "RetailerCartItem"("organizationId", "updatedAt");

ALTER TABLE "RetailerCartItem"
  ADD CONSTRAINT "RetailerCartItem_organizationId_fkey"
  FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "RetailerCartItem"
  ADD CONSTRAINT "RetailerCartItem_offerId_fkey"
  FOREIGN KEY ("offerId") REFERENCES "ProductOffer"("id") ON DELETE CASCADE ON UPDATE CASCADE;
