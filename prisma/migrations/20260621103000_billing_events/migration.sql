CREATE TABLE "BillingEvent" (
  "id" TEXT NOT NULL,
  "organizationId" TEXT NOT NULL,
  "provider" TEXT NOT NULL DEFAULT 'stripe',
  "externalEventId" TEXT NOT NULL,
  "eventType" TEXT NOT NULL,
  "externalCustomerId" TEXT,
  "externalSubscriptionId" TEXT,
  "status" TEXT NOT NULL DEFAULT 'received',
  "amount" INTEGER,
  "currency" TEXT NOT NULL DEFAULT 'JPY',
  "payload" JSONB NOT NULL,
  "errorMessage" TEXT,
  "processedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,

  CONSTRAINT "BillingEvent_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "BillingEvent_provider_externalEventId_key"
  ON "BillingEvent"("provider", "externalEventId");

CREATE INDEX "BillingEvent_organizationId_provider_createdAt_idx"
  ON "BillingEvent"("organizationId", "provider", "createdAt");

CREATE INDEX "BillingEvent_organizationId_externalCustomerId_idx"
  ON "BillingEvent"("organizationId", "externalCustomerId");

CREATE INDEX "BillingEvent_organizationId_externalSubscriptionId_idx"
  ON "BillingEvent"("organizationId", "externalSubscriptionId");

ALTER TABLE "BillingEvent"
  ADD CONSTRAINT "BillingEvent_organizationId_fkey"
  FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;
