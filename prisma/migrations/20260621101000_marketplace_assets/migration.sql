CREATE TABLE "MarketplaceAsset" (
  "id" TEXT NOT NULL,
  "organizationId" TEXT NOT NULL,
  "assetType" TEXT NOT NULL,
  "title" TEXT NOT NULL,
  "category" TEXT NOT NULL,
  "targetIndustry" TEXT NOT NULL DEFAULT '広告会社',
  "summary" TEXT NOT NULL,
  "content" TEXT NOT NULL,
  "usageGuide" TEXT NOT NULL DEFAULT '',
  "tags" TEXT NOT NULL DEFAULT '',
  "priceTier" TEXT NOT NULL DEFAULT 'included',
  "status" TEXT NOT NULL DEFAULT 'draft',
  "sourceType" TEXT,
  "sourceId" TEXT,
  "createdById" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,

  CONSTRAINT "MarketplaceAsset_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "MarketplaceAsset_organizationId_assetType_status_idx"
  ON "MarketplaceAsset"("organizationId", "assetType", "status");

CREATE INDEX "MarketplaceAsset_organizationId_category_idx"
  ON "MarketplaceAsset"("organizationId", "category");

ALTER TABLE "MarketplaceAsset"
  ADD CONSTRAINT "MarketplaceAsset_organizationId_fkey"
  FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "MarketplaceAsset"
  ADD CONSTRAINT "MarketplaceAsset_createdById_fkey"
  FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

INSERT INTO "MarketplaceAsset" (
  "id",
  "organizationId",
  "assetType",
  "title",
  "category",
  "targetIndustry",
  "summary",
  "content",
  "usageGuide",
  "tags",
  "priceTier",
  "status",
  "updatedAt"
)
SELECT
  'marketplace_prompt_lp_' || "Organization"."id",
  "Organization"."id",
  'prompt_template',
  'LPファーストビュー改善テンプレート',
  'LP改善',
  '広告会社',
  'CVR改善提案用に、訴求軸、根拠、CTA、注意表現を整理するプロンプトテンプレートです。',
  'あなたは広告会社のLP改善担当です。以下の条件をもとに、ファーストビュー改善案を3案作成してください。薬機法、景表法、媒体審査、クライアント確認が必要な表現は断定せず、確認推奨として示してください。',
  'クライアント未公開情報や個人情報は入力しないでください。出力は人間レビュー後に利用します。',
  'LP,CVR,広告文案,媒体審査',
  'included',
  'published',
  CURRENT_TIMESTAMP
FROM "Organization";

INSERT INTO "MarketplaceAsset" (
  "id",
  "organizationId",
  "assetType",
  "title",
  "category",
  "targetIndustry",
  "summary",
  "content",
  "usageGuide",
  "tags",
  "priceTier",
  "status",
  "updatedAt"
)
SELECT
  'marketplace_rule_client_review_' || "Organization"."id",
  "Organization"."id",
  'policy_rule',
  'クライアント提出前AI生成物レビュー規程',
  'クライアント確認',
  '広告会社',
  'AI生成物をクライアントへ提出する前に、人間レビュー、権利確認、表現リスク確認を必須化するルールです。',
  'AI生成物をクライアント提出物、媒体入稿物、LP、SNS投稿、動画台本に利用する場合は、提出前に担当者が事実確認、薬機法・景表法、著作権、肖像権、媒体審査、クライアントNG表現を確認する。',
  '社内AI利用ルールへ展開し、申請チェックリストや研修にも反映してください。',
  'ルール,クライアント確認,著作権,景表法',
  'included',
  'published',
  CURRENT_TIMESTAMP
FROM "Organization";

INSERT INTO "MarketplaceAsset" (
  "id",
  "organizationId",
  "assetType",
  "title",
  "category",
  "targetIndustry",
  "summary",
  "content",
  "usageGuide",
  "tags",
  "priceTier",
  "status",
  "updatedAt"
)
SELECT
  'marketplace_training_ad_review_' || "Organization"."id",
  "Organization"."id",
  'training_course',
  '広告表現とAI安全利用の基礎研修',
  '社員研修',
  '広告会社',
  '広告制作・運用担当者向けに、生成AI利用時の入力禁止情報と広告表現リスクを学ぶ研修です。',
  '生成AIに入力してよい情報、入力してはいけない情報、未公開キャンペーン情報の扱い、薬機法・景表法、著作権、肖像権、媒体審査リスク、AI生成物の人間レビューを確認する。',
  'member/reviewer向けの必須研修として展開し、完了率を月次レポートで確認してください。',
  '研修,広告表現,薬機法,景表法,AI安全利用',
  'included',
  'published',
  CURRENT_TIMESTAMP
FROM "Organization";
