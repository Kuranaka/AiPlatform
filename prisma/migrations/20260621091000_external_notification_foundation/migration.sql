CREATE TABLE "NotificationChannel" (
  "id" TEXT NOT NULL,
  "organizationId" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "channelType" TEXT NOT NULL,
  "enabled" BOOLEAN NOT NULL DEFAULT false,
  "target" TEXT NOT NULL,
  "secretRef" TEXT,
  "eventTypes" TEXT NOT NULL DEFAULT 'all',
  "notes" TEXT NOT NULL DEFAULT '',
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,

  CONSTRAINT "NotificationChannel_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "NotificationDelivery" (
  "id" TEXT NOT NULL,
  "organizationId" TEXT NOT NULL,
  "notificationId" TEXT,
  "notificationChannelId" TEXT NOT NULL,
  "channelType" TEXT NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'queued',
  "payload" JSONB,
  "errorMessage" TEXT,
  "queuedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "deliveredAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,

  CONSTRAINT "NotificationDelivery_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "NotificationChannel_organizationId_channelType_enabled_idx"
  ON "NotificationChannel"("organizationId", "channelType", "enabled");

CREATE INDEX "NotificationDelivery_organizationId_status_createdAt_idx"
  ON "NotificationDelivery"("organizationId", "status", "createdAt");

CREATE INDEX "NotificationDelivery_notificationChannelId_status_idx"
  ON "NotificationDelivery"("notificationChannelId", "status");

ALTER TABLE "NotificationChannel"
  ADD CONSTRAINT "NotificationChannel_organizationId_fkey"
  FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "NotificationDelivery"
  ADD CONSTRAINT "NotificationDelivery_organizationId_fkey"
  FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "NotificationDelivery"
  ADD CONSTRAINT "NotificationDelivery_notificationId_fkey"
  FOREIGN KEY ("notificationId") REFERENCES "Notification"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "NotificationDelivery"
  ADD CONSTRAINT "NotificationDelivery_notificationChannelId_fkey"
  FOREIGN KEY ("notificationChannelId") REFERENCES "NotificationChannel"("id") ON DELETE CASCADE ON UPDATE CASCADE;

INSERT INTO "NotificationChannel" (
  "id",
  "organizationId",
  "name",
  "channelType",
  "enabled",
  "target",
  "eventTypes",
  "notes",
  "updatedAt"
)
SELECT
  'channel_email_' || "Organization"."id",
  "Organization"."id",
  '管理者メール通知',
  'email',
  false,
  'admin@example.com',
  'usage_request_created,usage_request_reviewed,creative_review_human_review_recommended',
  '本番拡張用のメール通知設定。実送信は未接続です。',
  CURRENT_TIMESTAMP
FROM "Organization";

INSERT INTO "NotificationChannel" (
  "id",
  "organizationId",
  "name",
  "channelType",
  "enabled",
  "target",
  "eventTypes",
  "notes",
  "updatedAt"
)
SELECT
  'channel_slack_' || "Organization"."id",
  "Organization"."id",
  'Slack #ai-governance',
  'slack',
  false,
  '#ai-governance',
  'usage_request_created,creative_review_human_review_recommended',
  'Webhook URLなどの秘匿値はsecretRefで管理する想定です。',
  CURRENT_TIMESTAMP
FROM "Organization";

INSERT INTO "NotificationChannel" (
  "id",
  "organizationId",
  "name",
  "channelType",
  "enabled",
  "target",
  "eventTypes",
  "notes",
  "updatedAt"
)
SELECT
  'channel_chatwork_' || "Organization"."id",
  "Organization"."id",
  'Chatwork AI運用ルーム',
  'chatwork',
  false,
  'room:example',
  'usage_request_created,usage_request_reviewed',
  '本番拡張用のChatwork通知設定。実送信は未接続です。',
  CURRENT_TIMESTAMP
FROM "Organization";

INSERT INTO "NotificationChannel" (
  "id",
  "organizationId",
  "name",
  "channelType",
  "enabled",
  "target",
  "eventTypes",
  "notes",
  "updatedAt"
)
SELECT
  'channel_teams_' || "Organization"."id",
  "Organization"."id",
  'Teams AI導入運用',
  'teams',
  false,
  'channel:example',
  'creative_review_human_review_recommended,creative_review_status_updated',
  '本番拡張用のTeams通知設定。実送信は未接続です。',
  CURRENT_TIMESTAMP
FROM "Organization";
