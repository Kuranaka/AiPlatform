CREATE TABLE "BillingPlan" (
  "id" TEXT NOT NULL,
  "code" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "description" TEXT NOT NULL,
  "monthlyPrice" INTEGER NOT NULL,
  "seatLimit" INTEGER,
  "featureNotes" TEXT NOT NULL,
  "isActive" BOOLEAN NOT NULL DEFAULT true,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,

  CONSTRAINT "BillingPlan_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "OrganizationSubscription" (
  "id" TEXT NOT NULL,
  "organizationId" TEXT NOT NULL,
  "billingPlanId" TEXT NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'trialing',
  "seatLimit" INTEGER NOT NULL,
  "currentSeats" INTEGER NOT NULL DEFAULT 0,
  "trialEndsAt" TIMESTAMP(3),
  "currentPeriodStart" TIMESTAMP(3),
  "currentPeriodEnd" TIMESTAMP(3),
  "nextBillingAmount" INTEGER NOT NULL DEFAULT 0,
  "externalCustomerId" TEXT,
  "externalSubscriptionId" TEXT,
  "notes" TEXT NOT NULL DEFAULT '',
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,

  CONSTRAINT "OrganizationSubscription_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "BillingPlan_code_key" ON "BillingPlan"("code");
CREATE UNIQUE INDEX "OrganizationSubscription_organizationId_key" ON "OrganizationSubscription"("organizationId");
CREATE INDEX "OrganizationSubscription_billingPlanId_status_idx" ON "OrganizationSubscription"("billingPlanId", "status");

ALTER TABLE "OrganizationSubscription"
  ADD CONSTRAINT "OrganizationSubscription_organizationId_fkey"
  FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "OrganizationSubscription"
  ADD CONSTRAINT "OrganizationSubscription_billingPlanId_fkey"
  FOREIGN KEY ("billingPlanId") REFERENCES "BillingPlan"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

INSERT INTO "BillingPlan" (
  "id",
  "code",
  "name",
  "description",
  "monthlyPrice",
  "seatLimit",
  "featureNotes",
  "updatedAt"
) VALUES
  ('billing_plan_trial', 'trial', 'トライアル', '導入検証向けの無料トライアル', 0, 10, 'AI活用診断、ルール、申請、ログ、広告表現チェックの基本機能', CURRENT_TIMESTAMP),
  ('billing_plan_standard', 'standard', 'Standard', '広告会社の部署単位利用向け', 98000, 50, '月次レポート、監査ログ、アプリ内通知、CSV出力', CURRENT_TIMESTAMP),
  ('billing_plan_enterprise', 'enterprise', 'Enterprise', '複数部署・全社展開向け', 298000, NULL, '高度な権限管理、外部通知、SSO、請求書払いを想定', CURRENT_TIMESTAMP);

INSERT INTO "OrganizationSubscription" (
  "id",
  "organizationId",
  "billingPlanId",
  "status",
  "seatLimit",
  "currentSeats",
  "trialEndsAt",
  "currentPeriodStart",
  "currentPeriodEnd",
  "nextBillingAmount",
  "notes",
  "updatedAt"
)
SELECT
  'subscription_' || "Organization"."id",
  "Organization"."id",
  'billing_plan_trial',
  'trialing',
  10,
  COALESCE("UserCount"."count", 0),
  CURRENT_TIMESTAMP + INTERVAL '30 days',
  CURRENT_TIMESTAMP,
  CURRENT_TIMESTAMP + INTERVAL '30 days',
  0,
  '既存組織に自動付与されたトライアル契約',
  CURRENT_TIMESTAMP
FROM "Organization"
LEFT JOIN (
  SELECT "organizationId", COUNT(*)::INTEGER AS "count"
  FROM "User"
  GROUP BY "organizationId"
) AS "UserCount" ON "UserCount"."organizationId" = "Organization"."id"
WHERE NOT EXISTS (
  SELECT 1
  FROM "OrganizationSubscription"
  WHERE "OrganizationSubscription"."organizationId" = "Organization"."id"
);
