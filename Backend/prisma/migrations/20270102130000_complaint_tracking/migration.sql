ALTER TABLE "SupportTicket"
  ADD COLUMN "publicTrackingTokenHash" VARCHAR(64);

CREATE UNIQUE INDEX "SupportTicket_publicTrackingTokenHash_key"
  ON "SupportTicket"("publicTrackingTokenHash");
