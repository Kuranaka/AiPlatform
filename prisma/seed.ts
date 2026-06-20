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

const adapter = new PrismaPg({
  connectionString: process.env.DATABASE_URL,
});

const prisma = new PrismaClient({ adapter });

async function main() {
  await prisma.usageLog.deleteMany();
  await prisma.auditLog.deleteMany();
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
  await prisma.user.deleteMany();
  await prisma.organization.deleteMany();

  const org = await prisma.organization.create({
    data: {
      name: "Blue Orbit Agency",
      industry: "総合広告会社",
    },
  });

  const admin = await prisma.user.create({
    data: {
      email: "admin@example.com",
      password: "password",
      name: "管理者ユーザー",
      department: "AI推進室",
      role: Role.ADMIN,
      organizationId: org.id,
    },
  });

  const member = await prisma.user.create({
    data: {
      email: "member@example.com",
      password: "password",
      name: "メンバーユーザー",
      department: "クリエイティブ局",
      role: Role.MEMBER,
      organizationId: org.id,
    },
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
