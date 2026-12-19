ALTER TABLE "CustomerOrder"
  ADD COLUMN "confirmationCode" TEXT;

CREATE UNIQUE INDEX "CustomerOrder_confirmationCode_key"
  ON "CustomerOrder"("confirmationCode");
