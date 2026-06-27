import "dotenv/config";
import {
  PrismaClient,
  RequestStatus,
  RiskLevel,
  RoadmapStatus,
  Role,
  TrainingStatus,
} from "@prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";

import { hashPassword } from "../src/lib/password";

const adapter = new PrismaPg({
  connectionString: process.env.DATABASE_URL,
});

const prisma = new PrismaClient({ adapter });

async function main() {
  await prisma.usageLog.deleteMany();
  await prisma.auditLog.deleteMany();
  await prisma.notificationDelivery.deleteMany();
  await prisma.notificationChannel.deleteMany();
  await prisma.notification.deleteMany();
  await prisma.reportSnapshot.deleteMany();
  await prisma.apiKey.deleteMany();
  await prisma.ssoSetting.deleteMany();
  await prisma.implementationTask.deleteMany();
  await prisma.implementationPackage.deleteMany();
  await prisma.marketplaceAsset.deleteMany();
  await prisma.usageRequest.deleteMany();
  await prisma.trainingCompletion.deleteMany();
  await prisma.trainingCourse.deleteMany();
  await prisma.promptTemplate.deleteMany();
  await prisma.project.deleteMany();
  await prisma.client.deleteMany();
  await prisma.policyRule.deleteMany();
  await prisma.aiTool.deleteMany();
  await prisma.roadmapItem.deleteMany();
  await prisma.workflowInventory.deleteMany();
  await prisma.assessment.deleteMany();
  await prisma.billingEvent.deleteMany();
  await prisma.organizationSubscription.deleteMany();
  await prisma.billingPlan.deleteMany();
  await prisma.user.deleteMany();
  await prisma.organization.deleteMany();

  const trialPlan = await prisma.billingPlan.create({
    data: {
      code: "trial",
      name: "トライアル",
      description: "導入検証向けの無料トライアル",
      monthlyPrice: 0,
      externalPriceId: process.env.STRIPE_PRICE_TRIAL || null,
      seatLimit: 10,
      featureNotes: "AI活用診断、ルール、申請、ログ、広告表現チェックの基本機能",
    },
  });

  await prisma.billingPlan.createMany({
    data: [
      {
        code: "standard",
        name: "Standard",
        description: "広告会社の部署単位利用向け",
        monthlyPrice: 98000,
        externalPriceId: process.env.STRIPE_PRICE_STANDARD || null,
        seatLimit: 50,
        featureNotes: "月次レポート、監査ログ、アプリ内通知、CSV出力",
      },
      {
        code: "enterprise",
        name: "Enterprise",
        description: "複数部署・全社展開向け",
        monthlyPrice: 298000,
        externalPriceId: process.env.STRIPE_PRICE_ENTERPRISE || null,
        seatLimit: null,
        featureNotes: "高度な権限管理、外部通知、SSO、請求書払いを想定",
      },
    ],
  });

  const org = await prisma.organization.create({
    data: {
      name: "Blue Orbit Agency",
      industry: "総合広告会社",
      dataRetentionDays: 1095,
      securityContactEmail: "security@example.com",
      securityNotes:
        "AI利用申請、利用ログ、広告表現チェック、監査ログ、共有レポートの保持目安を3年に設定しています。削除自動化は運用ジョブ側で管理します。",
    },
  });

  await prisma.user.create({
    data: {
      email: "owner@example.com",
      passwordHash: hashPassword("password"),
      name: "オーナーユーザー",
      department: "経営企画",
      role: Role.OWNER,
      organizationId: org.id,
    },
  });

  await prisma.organizationSubscription.create({
    data: {
      organizationId: org.id,
      billingPlanId: trialPlan.id,
      status: "trialing",
      seatLimit: 10,
      currentSeats: 6,
      trialEndsAt: new Date("2026-07-21"),
      currentPeriodStart: new Date("2026-06-21"),
      currentPeriodEnd: new Date("2026-07-21"),
      nextBillingAmount: 0,
      paymentMethod: "manual_invoice",
      billingContactEmail: "billing@example.com",
      notes: "本番ADRの課金管理に向けたトライアル契約データです。Stripe Checkout / Customer Portal とWebhook連携の検証に使えます。",
    },
  });

  const admin = await prisma.user.create({
    data: {
      email: "admin@example.com",
      passwordHash: hashPassword("password"),
      name: "管理者ユーザー",
      department: "AI推進室",
      role: Role.ADMIN,
      organizationId: org.id,
    },
  });

  await prisma.user.create({
    data: {
      email: "manager@example.com",
      passwordHash: hashPassword("password"),
      name: "マネージャーユーザー",
      department: "アカウント局",
      role: Role.MANAGER,
      organizationId: org.id,
    },
  });

  await prisma.user.create({
    data: {
      email: "reviewer@example.com",
      passwordHash: hashPassword("password"),
      name: "レビューユーザー",
      department: "法務・審査",
      role: Role.REVIEWER,
      organizationId: org.id,
    },
  });

  const member = await prisma.user.create({
    data: {
      email: "member@example.com",
      passwordHash: hashPassword("password"),
      name: "メンバーユーザー",
      department: "クリエイティブ局",
      role: Role.MEMBER,
      organizationId: org.id,
    },
  });

  await prisma.user.create({
    data: {
      email: "viewer@example.com",
      passwordHash: hashPassword("password"),
      name: "ビューワーユーザー",
      department: "外部パートナー",
      role: Role.VIEWER,
      organizationId: org.id,
    },
  });

  await prisma.notificationChannel.createMany({
    data: [
      {
        organizationId: org.id,
        name: "管理者メール通知",
        channelType: "email",
        enabled: false,
        target: "admin@example.com",
        eventTypes: "usage_request_created,usage_request_reviewed,usage_log_high_risk_created,usage_log_human_review_missing,training_completion_pending,creative_review_human_review_recommended,monthly_report_created",
        notes: "SMTP環境変数を設定すると送信できます。SMTPパスワードを個別管理する場合はsecretRefで参照します。",
      },
      {
        organizationId: org.id,
        name: "Slack #ai-governance",
        channelType: "slack",
        enabled: false,
        target: "#ai-governance",
        secretRef: "SLACK_AI_GOVERNANCE_WEBHOOK",
        eventTypes: "usage_request_created,usage_log_high_risk_created,creative_review_human_review_recommended",
        notes: "Webhook URLは環境変数やシークレット管理に置く想定です。",
      },
      {
        organizationId: org.id,
        name: "Chatwork AI運用ルーム",
        channelType: "chatwork",
        enabled: false,
        target: "room:example",
        secretRef: "CHATWORK_AI_ROOM_TOKEN",
        eventTypes: "usage_request_created,usage_request_reviewed,training_completion_pending",
        notes: "secretRefに対応する環境変数URLへPOSTする通知ジョブで送信できます。",
      },
      {
        organizationId: org.id,
        name: "Teams AI導入運用",
        channelType: "teams",
        enabled: false,
        target: "channel:example",
        secretRef: "TEAMS_AI_ENABLEMENT_WEBHOOK",
        eventTypes: "usage_log_human_review_missing,creative_review_human_review_recommended,creative_review_status_updated",
        notes: "secretRefに対応する環境変数URLへPOSTする通知ジョブで送信できます。",
      },
    ],
  });

  await prisma.ssoSetting.createMany({
    data: [
      {
        organizationId: org.id,
        providerType: "oidc",
        name: "OIDC / Google Workspace",
        enabled: false,
        enforced: false,
        domain: "example.com",
        issuer: "https://accounts.google.com",
        ssoUrl: "https://accounts.google.com/o/oauth2/v2/auth",
        clientId: "GOOGLE_WORKSPACE_CLIENT_ID",
        secretRef: "GOOGLE_WORKSPACE_CLIENT_SECRET",
        allowedRoles: "MEMBER",
        notes: "OIDCログイン用の設定。クライアントシークレットはsecretRefで参照します。",
      },
      {
        organizationId: org.id,
        providerType: "saml",
        name: "SAML / Entra ID",
        enabled: false,
        enforced: false,
        domain: "example.com",
        issuer: "https://login.microsoftonline.com/example/saml2",
        ssoUrl: "https://login.microsoftonline.com/example/saml2",
        certificateRef: "ENTRA_ID_SAML_CERT",
        allowedRoles: "MEMBER",
        notes: "SAMLは設定台帳として管理します。証明書はcertificateRefで参照します。",
      },
    ],
  });

  const implementationPackage = await prisma.implementationPackage.create({
    data: {
      organizationId: org.id,
      title: "広告会社向けAI導入支援パッケージ",
      status: "in_progress",
      startDate: new Date("2026-06-21"),
      endDate: new Date("2026-07-21"),
      consultantName: "AI導入コンサルタント",
      notes:
        "初期診断、社内ルール整備、研修、テンプレート展開、月次レビューをまとめた導入支援パッケージです。",
    },
  });

  await prisma.implementationTask.createMany({
    data: [
      {
        organizationId: org.id,
        implementationPackageId: implementationPackage.id,
        title: "AI活用診断レポートのレビュー",
        description:
          "診断結果をもとに、広告文案、LP、SNS、動画台本などの業務別課題と優先施策を整理します。",
        assigneeId: admin.id,
        dueDate: new Date("2026-06-28"),
        status: "todo",
      },
      {
        organizationId: org.id,
        implementationPackageId: implementationPackage.id,
        title: "社内AI利用ルールとクライアント確認フローの整備",
        description:
          "未公開キャンペーン情報、薬機法、景表法、著作権、肖像権、媒体審査に関する確認フローを整理します。",
        assigneeId: admin.id,
        dueDate: new Date("2026-07-05"),
        status: "in_progress",
      },
      {
        organizationId: org.id,
        implementationPackageId: implementationPackage.id,
        title: "研修とテンプレート展開の定着確認",
        description:
          "社員研修の完了状況と、業務別プロンプトテンプレートの利用ログを確認して月次レビューにつなげます。",
        assigneeId: member.id,
        dueDate: new Date("2026-07-21"),
        status: "todo",
      },
    ],
  });

  await prisma.marketplaceAsset.createMany({
    data: [
      {
        organizationId: org.id,
        assetType: "prompt_template",
        title: "LPファーストビュー改善テンプレート",
        category: "LP改善",
        targetIndustry: "広告会社",
        summary: "CVR改善提案用に、訴求軸、根拠、CTA、注意表現を整理するプロンプトテンプレートです。",
        content:
          "あなたは広告会社のLP改善担当です。以下の条件をもとに、ファーストビュー改善案を3案作成してください。薬機法、景表法、媒体審査、クライアント確認が必要な表現は断定せず、確認推奨として示してください。",
        usageGuide:
          "クライアント未公開情報や個人情報は入力しないでください。出力は人間レビュー後に利用します。",
        tags: "LP,CVR,広告文案,媒体審査",
        priceTier: "included",
        status: "published",
        createdById: admin.id,
      },
      {
        organizationId: org.id,
        assetType: "policy_rule",
        title: "クライアント提出前AI生成物レビュー規程",
        category: "クライアント確認",
        targetIndustry: "広告会社",
        summary:
          "AI生成物をクライアントへ提出する前に、人間レビュー、権利確認、表現リスク確認を必須化するルールです。",
        content:
          "AI生成物をクライアント提出物、媒体入稿物、LP、SNS投稿、動画台本に利用する場合は、提出前に担当者が事実確認、薬機法・景表法、著作権、肖像権、媒体審査、クライアントNG表現を確認する。",
        usageGuide: "社内AI利用ルールへ展開し、申請チェックリストや研修にも反映してください。",
        tags: "ルール,クライアント確認,著作権,景表法",
        priceTier: "included",
        status: "published",
        createdById: admin.id,
      },
      {
        organizationId: org.id,
        assetType: "training_course",
        title: "広告表現とAI安全利用の基礎研修",
        category: "社員研修",
        targetIndustry: "広告会社",
        summary:
          "広告制作・運用担当者向けに、生成AI利用時の入力禁止情報と広告表現リスクを学ぶ研修です。",
        content:
          "生成AIに入力してよい情報、入力してはいけない情報、未公開キャンペーン情報の扱い、薬機法・景表法、著作権、肖像権、媒体審査リスク、AI生成物の人間レビューを確認する。",
        usageGuide: "member/reviewer向けの必須研修として展開し、完了率を月次レポートで確認してください。",
        tags: "研修,広告表現,薬機法,景表法,AI安全利用",
        priceTier: "included",
        status: "published",
        createdById: admin.id,
      },
    ],
  });

  await prisma.assessment.createMany({
    data: [
      {
        organizationId: org.id,
        category: "社内ルール整備",
        score: 62,
        adoptionScore: 62,
        riskScore: 54,
        riskLevel: "中リスク",
        judgement: "一部活用段階",
        issues: "薬機法・景表法・著作権のレビュー導線が部署ごとに異なる。",
        priorityActions: "AI利用ルールを明文化する\n広告表現リスクの確認フローを整備する",
        note: "生成AI利用規程はあるが、薬機法・景表法・著作権のレビュー導線が部署ごとに異なる。",
        recommendation: "媒体審査前のAI利用チェックリストとクライアント確認フローを統一する。",
        createdById: admin.id,
      },
      {
        organizationId: org.id,
        category: "業務活用度",
        score: 74,
        adoptionScore: 74,
        riskScore: 38,
        riskLevel: "中リスク",
        judgement: "運用定着段階",
        issues: "効果測定が個人メモに分散している。",
        priorityActions: "AI利用ログ運用を開始する\n削減時間を月次レポート化する",
        note: "広告文案、LP構成、SNS投稿案、動画台本で試行が進む一方、効果測定が個人メモに分散。",
        recommendation: "削減時間と品質スコアを利用ログに集約し、案件別に可視化する。",
        createdById: admin.id,
      },
      {
        organizationId: org.id,
        category: "教育・定着",
        score: 48,
        adoptionScore: 48,
        riskScore: 66,
        riskLevel: "高リスク",
        judgement: "一部活用段階",
        issues: "新卒・中途向けの基礎研修が未整備。",
        priorityActions: "社員向け生成AI安全利用研修を実施する\nクライアント情報の入力禁止ルールを明文化する",
        note: "新卒・中途向けの基礎研修は未整備。未公開キャンペーン情報の扱いに不安がある。",
        recommendation: "必修研修と完了管理を先に導入し、承認条件に反映する。",
        createdById: admin.id,
      },
    ],
  });

  await prisma.workflowInventory.createMany({
    data: [
      {
        organizationId: org.id,
        department: "クリエイティブ局",
        taskName: "SNS投稿案の初稿作成",
        campaignContext: "新商品ローンチのX/Instagram投稿",
        currentHours: 18,
        monthlyVolume: 24,
        aiOpportunity: "投稿切り口、ハッシュタグ、トーン別バリエーション作成",
        riskNotes: "未公開キャンペーン情報、肖像権、誇大表現",
        priority: "高",
        createdById: admin.id,
      },
      {
        organizationId: org.id,
        department: "ストラテジー局",
        taskName: "LP改善仮説の整理",
        campaignContext: "CVR改善提案資料",
        currentHours: 32,
        monthlyVolume: 10,
        aiOpportunity: "競合訴求の分解、ファーストビュー案、A/Bテスト仮説",
        riskNotes: "クライアント未公開数値、競合比較の根拠",
        priority: "中",
        createdById: admin.id,
      },
      {
        organizationId: org.id,
        department: "メディア局",
        taskName: "媒体審査コメントの一次整理",
        campaignContext: "Google/Meta/Yahoo広告審査",
        currentHours: 12,
        monthlyVolume: 35,
        aiOpportunity: "審査NG理由の分類、差し替え表現案",
        riskNotes: "薬機法、景表法、媒体ポリシーの誤解釈",
        priority: "高",
        createdById: admin.id,
      },
    ],
  });

  await prisma.roadmapItem.createMany({
    data: [
      {
        organizationId: org.id,
        title: "AI利用ルールと承認フローの全社展開",
        phase: "Phase 1",
        owner: "AI推進室",
        dueDate: new Date("2026-07-31"),
        status: RoadmapStatus.IN_PROGRESS,
        impact: "未承認利用を減らし、案件ごとのAI利用可否を明確化",
      },
      {
        organizationId: org.id,
        title: "職種別プロンプトテンプレートの整備",
        phase: "Phase 2",
        owner: "クリエイティブ局",
        dueDate: new Date("2026-08-30"),
        status: RoadmapStatus.PLANNED,
        impact: "広告文案、バナー、動画台本、LPの初稿時間を25%削減",
      },
      {
        organizationId: org.id,
        title: "利用ログから削減時間を月次レポート化",
        phase: "Phase 3",
        owner: "経営企画",
        dueDate: new Date("2026-09-30"),
        status: RoadmapStatus.PLANNED,
        impact: "部署別ROIと研修完了率を可視化",
      },
    ],
  });

  const chatgpt = await prisma.aiTool.create({
    data: {
      organizationId: org.id,
      name: "ChatGPT Team",
      vendor: "OpenAI",
      category: "テキスト生成",
      approved: true,
      useCases: "広告文案、LP構成、SNS投稿、議事録要約",
      riskLevel: RiskLevel.MEDIUM,
      conditions: "未公開キャンペーン情報と個人情報は入力禁止。クライアント提出前に人手レビュー必須。",
    },
  });

  const midjourney = await prisma.aiTool.create({
    data: {
      organizationId: org.id,
      name: "Midjourney",
      vendor: "Midjourney",
      category: "画像生成",
      approved: false,
      useCases: "バナーラフ、キービジュアルのムードボード",
      riskLevel: RiskLevel.HIGH,
      conditions: "商用利用前に著作権・肖像権・学習元リスクを法務確認。",
    },
  });

  const claude = await prisma.aiTool.create({
    data: {
      organizationId: org.id,
      name: "Claude",
      vendor: "Anthropic",
      category: "長文レビュー",
      approved: true,
      useCases: "提案書レビュー、規約比較、長文資料の要約",
      riskLevel: RiskLevel.MEDIUM,
      conditions: "契約書・NDA対象資料は匿名化して入力。",
    },
  });

  await prisma.policyRule.createMany({
    data: [
      {
        organizationId: org.id,
        title: "未公開キャンペーン情報の入力禁止",
        category: "情報管理",
        body: "発売前商品、媒体出稿計画、タレント起用、予算、KPIなど未公開情報は承認済み環境以外へ入力しない。",
        severity: RiskLevel.HIGH,
      },
      {
        organizationId: org.id,
        title: "薬機法・景表法表現は専門レビュー必須",
        category: "法務・審査",
        body: "健康食品、化粧品、医療関連の広告文案はAI出力を根拠にせず、法務または審査担当の確認後に提出する。",
        severity: RiskLevel.HIGH,
      },
      {
        organizationId: org.id,
        title: "画像生成物の権利確認",
        category: "著作権・肖像権",
        body: "実在人物に類似する生成画像、既存キャラクター風の表現、ブランドロゴ風素材はクライアント提出不可。",
        severity: RiskLevel.MEDIUM,
      },
    ],
  });

  const client = await prisma.client.create({
    data: {
      organizationId: org.id,
      name: "Sakura Wellness",
      industry: "D2C健康食品",
      notes: "薬機法・景表法レビューを必ず通す。クライアント確認は2営業日前まで。",
    },
  });

  const project = await prisma.project.create({
    data: {
      organizationId: org.id,
      clientId: client.id,
      name: "夏の美容サプリキャンペーン",
      status: "進行中",
      confidentialInfo: "未公開LP、初回限定価格、インフルエンサー候補リスト",
      notes: "AI利用は文案の初稿と媒体審査コメント整理に限定。",
      startsOn: new Date("2026-06-01"),
      endsOn: new Date("2026-08-31"),
    },
  });

  const template = await prisma.promptTemplate.create({
    data: {
      organizationId: org.id,
      title: "薬機法に配慮した広告文案の言い換え",
      workflow: "広告文案",
      category: "法務レビュー前の表現調整",
      body: "あなたは広告審査の補助者です。以下の文案について、効果効能を断定しない表現へ3案言い換えてください。薬機法・景表法上の注意点も箇条書きで示してください。",
      caution: "AI出力は審査通過を保証しない。提出前に法務レビューを必ず実施。",
      owner: "AI推進室",
    },
  });

  const training = await prisma.trainingCourse.create({
    data: {
      organizationId: org.id,
      title: "広告会社のための生成AI安全利用基礎",
      description: "クライアント情報、著作権、肖像権、媒体審査、薬機法・景表法の基本を扱う30分研修。",
      requiredFor: Role.MEMBER,
    },
  });

  await prisma.trainingCompletion.createMany({
    data: [
      {
        userId: admin.id,
        courseId: training.id,
        status: TrainingStatus.COMPLETED,
        completedAt: new Date("2026-06-03"),
      },
      {
        userId: member.id,
        courseId: training.id,
        status: TrainingStatus.IN_PROGRESS,
      },
    ],
  });

  const request = await prisma.usageRequest.create({
    data: {
      organizationId: org.id,
      applicantId: member.id,
      toolId: chatgpt.id,
      projectId: project.id,
      title: "美容サプリLPのファーストビュー案作成",
      purpose: "LP改善提案用に、薬機法に配慮した訴求軸の初稿を作る。",
      dataCategory: "匿名化した既存LP文案、公開済み商品特徴",
      clientCheck: true,
      legalCheck: true,
      copyrightCheck: true,
      status: RequestStatus.APPROVED,
      reviewedById: admin.id,
    },
  });

  await prisma.usageRequest.create({
    data: {
      organizationId: org.id,
      applicantId: member.id,
      toolId: midjourney.id,
      projectId: project.id,
      title: "バナー用モデル画像の生成",
      purpose: "SNSバナーの人物入りラフを生成したい。",
      dataCategory: "参考トーン、競合バナー、商品イメージ",
      clientCheck: false,
      legalCheck: false,
      copyrightCheck: false,
      status: RequestStatus.PENDING,
    },
  });

  await prisma.usageLog.createMany({
    data: [
      {
        organizationId: org.id,
        userId: member.id,
        requestId: request.id,
        toolId: chatgpt.id,
        projectId: project.id,
        templateId: template.id,
        workType: "LP",
        usagePurpose: "LP改善提案用に、薬機法に配慮した訴求軸の初稿を作る。",
        inputDataCategory: "匿名化した既存LP文案、公開済み商品特徴",
        description: "FV見出しとCTA周辺コピーの初稿を5案作成し、法務確認用メモも整理。",
        outputDestination: "社内提案資料",
        minutesSaved: 90,
        qualityScore: 4,
        humanReviewed: true,
        riskIncident: false,
        riskMemo: "薬機法観点は法務レビューへ回付済み。",
      },
      {
        organizationId: org.id,
        userId: admin.id,
        toolId: claude.id,
        projectId: project.id,
        workType: "媒体審査",
        usagePurpose: "媒体審査NGコメントの分類と代替表現の整理。",
        inputDataCategory: "媒体審査コメント、公開済み広告文案",
        description: "Meta広告の審査NGコメントを分類し、代替表現を整理。",
        outputDestination: "審査対応メモ",
        minutesSaved: 45,
        qualityScore: 5,
        humanReviewed: true,
        riskIncident: false,
        riskMemo: "媒体ポリシー最終判断はメディア局が確認。",
      },
    ],
  });

  await prisma.auditLog.createMany({
    data: [
      {
        organizationId: org.id,
        userId: admin.id,
        action: "SEED_INITIALIZED",
        resourceType: "system",
        detail: "広告会社向けデモデータを初期化しました。",
      },
      {
        organizationId: org.id,
        userId: member.id,
        action: "USAGE_LOG_CREATED",
        resourceType: "usage_log",
        detail: "LP改善提案の利用ログを作成しました。",
      },
    ],
  });
}

main()
  .then(async () => {
    await prisma.$disconnect();
  })
  .catch(async (error) => {
    console.error(error);
    await prisma.$disconnect();
    process.exit(1);
  });
