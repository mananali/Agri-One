CREATE TABLE "AuthRateLimitBucket" (
    "keyHash" CHAR(64) NOT NULL,
    "windowStartedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "hitCount" INTEGER NOT NULL DEFAULT 0,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "AuthRateLimitBucket_pkey" PRIMARY KEY ("keyHash")
);

CREATE INDEX "AuthRateLimitBucket_windowStartedAt_idx"
ON "AuthRateLimitBucket"("windowStartedAt");
