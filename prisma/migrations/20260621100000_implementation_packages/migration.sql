CREATE TABLE "ImplementationPackage" (
  "id" TEXT NOT NULL,
  "organizationId" TEXT NOT NULL,
  "title" TEXT NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'proposed',
  "startDate" TIMESTAMP(3),
  "endDate" TIMESTAMP(3),
  "consultantName" TEXT NOT NULL,
  "notes" TEXT NOT NULL DEFAULT '',
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,

  CONSTRAINT "ImplementationPackage_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "ImplementationTask" (
  "id" TEXT NOT NULL,
  "organizationId" TEXT NOT NULL,
  "implementationPackageId" TEXT NOT NULL,
  "title" TEXT NOT NULL,
  "description" TEXT NOT NULL DEFAULT '',
  "assigneeId" TEXT,
  "dueDate" TIMESTAMP(3),
  "status" TEXT NOT NULL DEFAULT 'todo',
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,

  CONSTRAINT "ImplementationTask_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "ImplementationPackage_organizationId_status_startDate_idx"
  ON "ImplementationPackage"("organizationId", "status", "startDate");

CREATE INDEX "ImplementationTask_organizationId_status_dueDate_idx"
  ON "ImplementationTask"("organizationId", "status", "dueDate");

CREATE INDEX "ImplementationTask_implementationPackageId_status_idx"
  ON "ImplementationTask"("implementationPackageId", "status");

ALTER TABLE "ImplementationPackage"
  ADD CONSTRAINT "ImplementationPackage_organizationId_fkey"
  FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "ImplementationTask"
  ADD CONSTRAINT "ImplementationTask_organizationId_fkey"
  FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "ImplementationTask"
  ADD CONSTRAINT "ImplementationTask_implementationPackageId_fkey"
  FOREIGN KEY ("implementationPackageId") REFERENCES "ImplementationPackage"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "ImplementationTask"
  ADD CONSTRAINT "ImplementationTask_assigneeId_fkey"
  FOREIGN KEY ("assigneeId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

INSERT INTO "ImplementationPackage" (
  "id",
  "organizationId",
  "title",
  "status",
  "startDate",
  "endDate",
  "consultantName",
  "notes",
  "updatedAt"
)
SELECT
  'implementation_package_' || "Organization"."id",
  "Organization"."id",
  '広告会社向けAI導入支援パッケージ',
  'in_progress',
  CURRENT_TIMESTAMP,
  CURRENT_TIMESTAMP + INTERVAL '30 days',
  'AI導入コンサルタント',
  '初期診断、社内ルール整備、研修、テンプレート展開、月次レビューをまとめた導入支援パッケージです。',
  CURRENT_TIMESTAMP
FROM "Organization"
WHERE NOT EXISTS (
  SELECT 1
  FROM "ImplementationPackage"
  WHERE "ImplementationPackage"."organizationId" = "Organization"."id"
);

INSERT INTO "ImplementationTask" (
  "id",
  "organizationId",
  "implementationPackageId",
  "title",
  "description",
  "dueDate",
  "status",
  "updatedAt"
)
SELECT
  'implementation_task_diagnosis_' || "Organization"."id",
  "Organization"."id",
  'implementation_package_' || "Organization"."id",
  'AI活用診断レポートのレビュー',
  '診断結果をもとに、広告文案、LP、SNS、動画台本などの業務別課題と優先施策を整理します。',
  CURRENT_TIMESTAMP + INTERVAL '7 days',
  'todo',
  CURRENT_TIMESTAMP
FROM "Organization"
WHERE EXISTS (
  SELECT 1
  FROM "ImplementationPackage"
  WHERE "ImplementationPackage"."id" = 'implementation_package_' || "Organization"."id"
);

INSERT INTO "ImplementationTask" (
  "id",
  "organizationId",
  "implementationPackageId",
  "title",
  "description",
  "dueDate",
  "status",
  "updatedAt"
)
SELECT
  'implementation_task_rules_' || "Organization"."id",
  "Organization"."id",
  'implementation_package_' || "Organization"."id",
  '社内AI利用ルールとクライアント確認フローの整備',
  '未公開キャンペーン情報、薬機法、景表法、著作権、肖像権、媒体審査に関する確認フローを整理します。',
  CURRENT_TIMESTAMP + INTERVAL '14 days',
  'in_progress',
  CURRENT_TIMESTAMP
FROM "Organization"
WHERE EXISTS (
  SELECT 1
  FROM "ImplementationPackage"
  WHERE "ImplementationPackage"."id" = 'implementation_package_' || "Organization"."id"
);

INSERT INTO "ImplementationTask" (
  "id",
  "organizationId",
  "implementationPackageId",
  "title",
  "description",
  "dueDate",
  "status",
  "updatedAt"
)
SELECT
  'implementation_task_training_' || "Organization"."id",
  "Organization"."id",
  'implementation_package_' || "Organization"."id",
  '研修とテンプレート展開の定着確認',
  '社員研修の完了状況と、業務別プロンプトテンプレートの利用ログを確認して月次レビューにつなげます。',
  CURRENT_TIMESTAMP + INTERVAL '30 days',
  'todo',
  CURRENT_TIMESTAMP
FROM "Organization"
WHERE EXISTS (
  SELECT 1
  FROM "ImplementationPackage"
  WHERE "ImplementationPackage"."id" = 'implementation_package_' || "Organization"."id"
);
