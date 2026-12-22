ALTER TABLE "Organization" ADD COLUMN "retailerCreditLimit" DECIMAL(12,2);
ALTER TABLE "CustomerOrder" ADD COLUMN "deliveryFee" DECIMAL(12,2) NOT NULL DEFAULT 0;
