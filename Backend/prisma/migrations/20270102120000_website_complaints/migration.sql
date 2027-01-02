ALTER TABLE "SupportTicket"
  ALTER COLUMN "organizationId" DROP NOT NULL,
  ADD COLUMN "contactName" VARCHAR(120),
  ADD COLUMN "contactEmail" VARCHAR(254),
  ADD COLUMN "contactPhone" VARCHAR(30);
