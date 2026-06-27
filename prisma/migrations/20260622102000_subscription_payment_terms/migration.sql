ALTER TABLE "OrganizationSubscription"
  ADD COLUMN "paymentMethod" TEXT NOT NULL DEFAULT 'manual_invoice',
  ADD COLUMN "billingContactEmail" TEXT;

UPDATE "OrganizationSubscription"
SET "paymentMethod" = 'stripe'
WHERE "externalCustomerId" IS NOT NULL OR "externalSubscriptionId" IS NOT NULL;
