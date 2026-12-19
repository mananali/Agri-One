ALTER TABLE "Product"
  ADD COLUMN "hsnCode" TEXT,
  ADD COLUMN "taxInclusivePrice" BOOLEAN NOT NULL DEFAULT false;

ALTER TABLE "CustomerOrder"
  ADD COLUMN "deliveryState" TEXT;

ALTER TABLE "OrderLine"
  ADD COLUMN "hsnCodeSnapshot" TEXT,
  ADD COLUMN "taxInclusiveSnapshot" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN "taxableAmount" DECIMAL(12,2) NOT NULL DEFAULT 0,
  ADD COLUMN "cgstAmount" DECIMAL(12,2) NOT NULL DEFAULT 0,
  ADD COLUMN "sgstAmount" DECIMAL(12,2) NOT NULL DEFAULT 0,
  ADD COLUMN "igstAmount" DECIMAL(12,2) NOT NULL DEFAULT 0;

CREATE TABLE "InvoiceSequence" (
  "financialYear" TEXT NOT NULL,
  "currentNumber" INTEGER NOT NULL DEFAULT 0,
  CONSTRAINT "InvoiceSequence_pkey" PRIMARY KEY ("financialYear")
);

CREATE TABLE "TaxInvoice" (
  "id" TEXT NOT NULL,
  "customerOrderId" TEXT NOT NULL,
  "invoiceNumber" TEXT NOT NULL,
  "issuedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "snapshot" JSONB NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "TaxInvoice_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "TaxInvoice_customerOrderId_key" ON "TaxInvoice"("customerOrderId");
CREATE UNIQUE INDEX "TaxInvoice_invoiceNumber_key" ON "TaxInvoice"("invoiceNumber");
ALTER TABLE "TaxInvoice" ADD CONSTRAINT "TaxInvoice_customerOrderId_fkey"
  FOREIGN KEY ("customerOrderId") REFERENCES "CustomerOrder"("id") ON DELETE CASCADE ON UPDATE CASCADE;
