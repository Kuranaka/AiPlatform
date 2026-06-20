"use server";

import {
  RequestStatus,
  RiskLevel,
  RoadmapStatus,
  Role,
  TrainingStatus,
} from "@prisma/client";
import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";

import { assertAdmin, requireUser, SESSION_COOKIE } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

type EntityKind =
  | "assessment"
  | "workflow"
  | "roadmap"
  | "tool"
  | "policy"
  | "client"
  | "project"
  | "template"
  | "training"
  | "request"
  | "log"
  | "creative_review";

function text(formData: FormData, key: string) {
  return String(formData.get(key) ?? "").trim();
}

function numberValue(formData: FormData, key: string, fallback = 0) {
  const value = Number(formData.get(key));
  return Number.isFinite(value) ? value : fallback;
}

function boolValue(formData: FormData, key: string) {
  return formData.get(key) === "on";
}

function optionalDate(formData: FormData, key: string) {
  const value = text(formData, key);
  return value ? new Date(value) : null;
}

function optionalId(formData: FormData, key: string) {
  const value = text(formData, key);
  return value || null;
}

const creativeReviewRules = [
  {
    keyword: "絶対",
    category: "断定表現",
    severity: "high",
    reason: "成果や効果を断定している印象を与える可能性があります。",
    suggestedRevision: "可能性があります、期待できます、など根拠に応じた表現へ調整してください。",
  },
  {
    keyword: "必ず",
    category: "断定表現",
    severity: "high",
    reason: "必ず成果が出るような断定表現として受け取られる可能性があります。",
    suggestedRevision: "条件や個人差があることを踏まえた表現へ変更してください。",
  },
  {
    keyword: "100%",
    category: "断定表現",
    severity: "high",
    reason: "完全性を示す表現は根拠資料の確認が必要になる可能性があります。",
    suggestedRevision: "実績値や調査条件を明記するか、断定を避けた表現へ調整してください。",
  },
  {
    keyword: "誰でも",
    category: "優良誤認リスク",
    severity: "medium",
    reason: "誰にでも同じ効果がある印象を与える可能性があります。",
    suggestedRevision: "対象条件や個人差を踏まえた表現にしてください。",
  },
  {
    keyword: "確実に",
    category: "断定表現",
    severity: "high",
    reason: "結果を保証する表現として見られる可能性があります。",
    suggestedRevision: "確実性を弱め、根拠の範囲内で表現してください。",
  },
  {
    keyword: "No.1",
    category: "根拠資料確認",
    severity: "high",
    reason: "No.1表示には調査条件、対象範囲、時点などの根拠確認が必要です。",
    suggestedRevision: "調査機関、調査期間、対象範囲を併記するか、別表現を検討してください。",
  },
  {
    keyword: "日本一",
    category: "景表法リスク",
    severity: "high",
    reason: "最上級表示は客観的根拠の確認が必要になる可能性があります。",
    suggestedRevision: "根拠資料を確認し、条件を明記してください。",
  },
  {
    keyword: "業界初",
    category: "根拠資料確認",
    severity: "medium",
    reason: "業界初表示は定義や調査範囲の確認が必要です。",
    suggestedRevision: "業界の範囲と確認方法を明確にしてください。",
  },
  {
    keyword: "医師も認めた",
    category: "権威付け表現",
    severity: "high",
    reason: "専門家の推薦・関与を示す表現は根拠と表示条件の確認が必要です。",
    suggestedRevision: "推薦の事実、範囲、個人名/所属の表示可否を確認してください。",
  },
  {
    keyword: "専門家推薦",
    category: "権威付け表現",
    severity: "high",
    reason: "権威付け表現として、推薦の実態や根拠確認が必要になる可能性があります。",
    suggestedRevision: "推薦者、推薦条件、監修範囲を明記できるか確認してください。",
  },
  {
    keyword: "飲むだけで",
    category: "薬機法リスク",
    severity: "high",
    reason: "摂取だけで効果が出る印象を与える可能性があり、薬機法観点の確認を推奨します。",
    suggestedRevision: "生活習慣や個人差を踏まえ、効果を断定しない表現にしてください。",
  },
  {
    keyword: "痩せる",
    category: "薬機法リスク",
    severity: "high",
    reason: "身体変化を直接うたう表現は薬機法・景表法観点の確認が必要です。",
    suggestedRevision: "健康的な生活をサポート、など補助的な表現を検討してください。",
  },
  {
    keyword: "治る",
    category: "薬機法リスク",
    severity: "high",
    reason: "疾病の治癒を示す表現は薬機法上の確認を強く推奨します。",
    suggestedRevision: "医薬品的な効能効果を示さない表現へ変更してください。",
  },
  {
    keyword: "改善する",
    category: "薬機法リスク",
    severity: "medium",
    reason: "身体状態や症状の改善を示す場合、商材によっては確認が必要です。",
    suggestedRevision: "何を、どの範囲で、どの根拠に基づき表現できるか確認してください。",
  },
  {
    keyword: "副作用なし",
    category: "薬機法リスク",
    severity: "high",
    reason: "安全性を断定する表現として見られる可能性があります。",
    suggestedRevision: "安全性について断定せず、注意事項や対象条件を確認してください。",
  },
  {
    keyword: "完全無料",
    category: "有利誤認リスク",
    severity: "medium",
    reason: "費用条件が限定的な場合、有利誤認につながる可能性があります。",
    suggestedRevision: "無料範囲、期間、条件、追加費用の有無を明記してください。",
  },
  {
    keyword: "今だけ必ず",
    category: "有利誤認リスク",
    severity: "medium",
    reason: "限定性と確実性を組み合わせた訴求は条件確認を推奨します。",
    suggestedRevision: "期間、対象、条件を明確にし、断定を避けてください。",
  },
  {
    keyword: "返金保証",
    category: "有利誤認リスク",
    severity: "low",
    reason: "保証条件が明確でない場合、誤認につながる可能性があります。",
    suggestedRevision: "返金条件、対象期間、手続き、除外条件を併記してください。",
  },
  {
    keyword: "最安値",
    category: "景表法リスク",
    severity: "high",
    reason: "価格優位性の最上級表示には比較条件と根拠確認が必要です。",
    suggestedRevision: "比較対象、調査日時、条件を明記するか別表現を検討してください。",
  },
  {
    keyword: "効果を実感",
    category: "薬機法リスク",
    severity: "medium",
    reason: "効果実感を示す表現は商材や表示文脈により確認が必要です。",
    suggestedRevision: "個人の感想である旨や根拠範囲を確認してください。",
  },
] as const;

function detectCreativeFindings(originalText: string) {
  const normalized = originalText.toLowerCase();
  const seen = new Set<string>();

  return creativeReviewRules
    .filter((rule) => normalized.includes(rule.keyword.toLowerCase()))
    .filter((rule) => {
      const key = `${rule.keyword}:${rule.category}`;
      if (seen.has(key)) {
        return false;
      }
      seen.add(key);
      return true;
    })
    .map((rule) => ({
      matchedText: rule.keyword,
      category: rule.category,
      severity: rule.severity,
      reason: rule.reason,
      suggestedRevision: rule.suggestedRevision,
      requiresHumanReview: rule.severity === "high" || rule.severity === "medium",
    }));
}

function overallCreativeRisk(findings: Array<{ severity: string }>) {
  if (findings.some((finding) => finding.severity === "high")) return "high";
  if (findings.some((finding) => finding.severity === "medium")) return "medium";
  return "low";
}

function refresh() {
  revalidatePath("/");
}

async function writeAuditLog({
  organizationId,
  userId,
  action,
  resourceType,
  resourceId,
  detail,
}: {
  organizationId: string;
  userId?: string | null;
  action: string;
  resourceType: string;
  resourceId?: string | null;
  detail: string;
}) {
  await prisma.auditLog.create({
    data: {
      organizationId,
      userId,
      action,
      resourceType,
      resourceId,
      detail,
    },
  });
}

export async function login(formData: FormData) {
  const email = text(formData, "email");
  const password = text(formData, "password");
  const user = await prisma.user.findUnique({ where: { email } });

  if (!user || user.password !== password) {
    redirect("/login?error=1");
  }

  const cookieStore = await cookies();
  cookieStore.set(SESSION_COOKIE, user.id, {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 24 * 7,
  });

  await writeAuditLog({
    organizationId: user.organizationId,
    userId: user.id,
    action: "LOGIN",
    resourceType: "session",
    resourceId: user.id,
    detail: `${user.name} がログインしました。`,
  });

  redirect("/");
}

export async function logout() {
  const cookieStore = await cookies();
  cookieStore.delete(SESSION_COOKIE);
  redirect("/login");
}

const diagnosisQuestions = [
  {
    id: "aiUsage",
    label: "社員は生成AIを業務利用していますか？",
    options: {
      none: { label: "未使用", adoption: 0, risk: 65, priority: "まずは低リスク業務で生成AIの試行利用を開始する" },
      partial: { label: "一部利用", adoption: 50, risk: 45 },
      company: { label: "全社的に利用", adoption: 100, risk: 30 },
    },
  },
  {
    id: "policy",
    label: "社内AI利用ルールはありますか？",
    options: {
      none: { label: "ない", adoption: 0, risk: 100, priority: "AI利用ルールを明文化する" },
      draft: { label: "暫定あり", adoption: 50, risk: 55 },
      documented: { label: "明文化済み", adoption: 100, risk: 10 },
    },
  },
  {
    id: "clientDataPolicy",
    label: "クライアント情報をAIに入力しないルールはありますか？",
    options: {
      none: { label: "ない", adoption: 0, risk: 100, priority: "クライアント情報・個人情報の入力禁止ルールを明文化する" },
      verbal: { label: "口頭のみ", adoption: 45, risk: 70 },
      documented: { label: "明文化済み", adoption: 100, risk: 10 },
    },
  },
  {
    id: "usageLogs",
    label: "AI利用ログを残していますか？",
    options: {
      none: { label: "ない", adoption: 0, risk: 85, priority: "AI利用ログ運用を開始する" },
      partial: { label: "一部のみ", adoption: 55, risk: 50 },
      company: { label: "全社で記録", adoption: 100, risk: 15 },
    },
  },
  {
    id: "humanReview",
    label: "AI生成物を人間が確認していますか？",
    options: {
      none: { label: "していない", adoption: 0, risk: 100, priority: "AI生成物の人間レビューを必須化する" },
      partial: { label: "一部", adoption: 55, risk: 55 },
      always: { label: "必ず確認", adoption: 100, risk: 10 },
    },
  },
  {
    id: "adRiskReview",
    label: "広告表現リスクを確認していますか？",
    options: {
      none: { label: "していない", adoption: 0, risk: 100, priority: "薬機法・景表法・媒体審査リスクの確認フローを整備する" },
      owner: { label: "担当者判断", adoption: 50, risk: 60 },
      ruled: { label: "ルール化済み", adoption: 100, risk: 15 },
    },
  },
  {
    id: "training",
    label: "社員研修を実施していますか？",
    options: {
      none: { label: "未実施", adoption: 0, risk: 85, priority: "社員向け生成AI安全利用研修を実施する" },
      partial: { label: "一部実施", adoption: 55, risk: 50 },
      all: { label: "全員実施", adoption: 100, risk: 15 },
    },
  },
  {
    id: "templates",
    label: "業務別プロンプトテンプレートはありますか？",
    options: {
      none: { label: "ない", adoption: 0, risk: 55, priority: "業務別プロンプトテンプレートを会社管理にする" },
      personal: { label: "個人ごと", adoption: 55, risk: 45 },
      company: { label: "会社で管理", adoption: 100, risk: 15 },
    },
  },
  {
    id: "clientApproval",
    label: "クライアントごとのAI利用可否を確認していますか？",
    options: {
      none: { label: "していない", adoption: 0, risk: 100, priority: "案件ごとのAI利用可否確認フローを整備する" },
      partial: { label: "一部", adoption: 50, risk: 60 },
      each: { label: "案件ごとに確認", adoption: 100, risk: 10 },
    },
  },
  {
    id: "effectMeasurement",
    label: "AI導入効果を測定していますか？",
    options: {
      none: { label: "していない", adoption: 0, risk: 65, priority: "削減時間と品質スコアを利用ログで測定する" },
      intuition: { label: "感覚値", adoption: 50, risk: 45 },
      logs: { label: "ログで測定", adoption: 100, risk: 15 },
    },
  },
  {
    id: "toolRegistry",
    label: "利用可能なAIツールを台帳管理していますか？",
    options: {
      none: { label: "していない", adoption: 0, risk: 80, priority: "AIツール台帳を作成し、承認済みツールを明確化する" },
      partial: { label: "一部のみ", adoption: 55, risk: 45 },
      managed: { label: "台帳管理済み", adoption: 100, risk: 10 },
    },
  },
  {
    id: "approvalFlow",
    label: "AI利用前の申請・承認フローはありますか？",
    options: {
      none: { label: "ない", adoption: 0, risk: 85, priority: "高リスク案件のAI利用申請・承認フローを整備する" },
      highRisk: { label: "高リスクのみ", adoption: 65, risk: 35 },
      all: { label: "全社で運用", adoption: 100, risk: 10 },
    },
  },
] as const;

function scoreBand(score: number) {
  if (score <= 30) return "導入準備段階";
  if (score <= 60) return "一部活用段階";
  if (score <= 80) return "運用定着段階";
  return "高度活用段階";
}

function riskBand(score: number) {
  if (score <= 30) return "低リスク";
  if (score <= 60) return "中リスク";
  return "高リスク";
}

type DiagnosisAnswer = {
  questionId: string;
  value: string;
};

function toDiagnosisAnswers(value: unknown): DiagnosisAnswer[] {
  if (!Array.isArray(value)) {
    return [];
  }

  return value
    .map((item) => {
      if (!item || typeof item !== "object") {
        return null;
      }
      const candidate = item as Record<string, unknown>;
      const questionId = typeof candidate.questionId === "string" ? candidate.questionId : "";
      const answerValue = typeof candidate.value === "string" ? candidate.value : "";

      return questionId && answerValue ? { questionId, value: answerValue } : null;
    })
    .filter((item): item is DiagnosisAnswer => Boolean(item));
}

function hasAnswer(answers: DiagnosisAnswer[], questionId: string, values: string[]) {
  return answers.some((answer) => answer.questionId === questionId && values.includes(answer.value));
}

function buildRoadmapCandidates(answers: DiagnosisAnswer[], adoptionScore: number) {
  const candidates: Array<{ title: string; phase: string; owner: string; impact: string }> = [];

  if (hasAnswer(answers, "policy", ["none", "draft"])) {
    candidates.push({
      title: "AI利用ルールを明文化する",
      phase: "Phase 1",
      owner: "AI推進室",
      impact: "未公開キャンペーン情報、個人情報、クライアント情報の入力禁止を全社で統一する",
    });
  }
  if (hasAnswer(answers, "training", ["none", "partial"])) {
    candidates.push({
      title: "社員向け生成AI安全利用研修を実施する",
      phase: "Phase 1",
      owner: "AI推進室",
      impact: "薬機法、景表法、著作権、肖像権、媒体審査の基本理解を揃える",
    });
  }
  if (hasAnswer(answers, "usageLogs", ["none", "partial"])) {
    candidates.push({
      title: "AI利用ログ運用を開始する",
      phase: "Phase 2",
      owner: "各部門長",
      impact: "削減時間、品質、人間レビュー有無を月次レポートへ反映できる状態にする",
    });
  }
  if (hasAnswer(answers, "clientApproval", ["none", "partial"])) {
    candidates.push({
      title: "案件ごとのAI利用可否確認フローを整備する",
      phase: "Phase 1",
      owner: "営業/アカウント部門",
      impact: "クライアントごとのAI利用条件を申請前に確認できるようにする",
    });
  }
  if (hasAnswer(answers, "humanReview", ["none", "partial"])) {
    candidates.push({
      title: "AI生成物の人間レビューを必須化する",
      phase: "Phase 1",
      owner: "クリエイティブ局",
      impact: "クライアント提出前の品質、権利、広告表現リスクを低減する",
    });
  }
  if (hasAnswer(answers, "adRiskReview", ["none", "owner"])) {
    candidates.push({
      title: "薬機法・景表法・媒体審査リスクの確認フローを整備する",
      phase: "Phase 1",
      owner: "法務/審査担当",
      impact: "広告表現のNGリスクを担当者判断から標準運用へ移行する",
    });
  }
  if (hasAnswer(answers, "aiUsage", ["none", "partial"]) || adoptionScore <= 60) {
    candidates.push({
      title: "広告文案作成とレポートコメント作成でパイロット運用を開始する",
      phase: "Phase 2",
      owner: "クリエイティブ局",
      impact: "低リスク業務からAI活用の成功事例を作る",
    });
  }
  if (hasAnswer(answers, "effectMeasurement", ["none", "intuition"])) {
    candidates.push({
      title: "月次AI活用レポートを確認する",
      phase: "Phase 3",
      owner: "経営企画",
      impact: "利用件数、削減時間、品質スコアを月次で振り返る",
    });
  }

  return candidates;
}

export async function createAssessment(formData: FormData) {
  const user = await requireUser();
  assertAdmin(user.role);

  const answers = diagnosisQuestions.map((question) => {
    const selected = text(formData, question.id) as keyof typeof question.options;
    const option = question.options[selected] ?? Object.values(question.options)[0];

    return {
      questionId: question.id,
      question: question.label,
      value: selected,
      answer: option.label,
      adoption: option.adoption,
      risk: option.risk,
      priority: "priority" in option ? option.priority : null,
    };
  });
  const adoptionScore = Math.round(
    answers.reduce((sum, answer) => sum + answer.adoption, 0) / answers.length,
  );
  const riskScore = Math.round(
    answers.reduce((sum, answer) => sum + answer.risk, 0) / answers.length,
  );
  const priorities = answers
    .map((answer) => answer.priority ?? "")
    .filter((priority) => priority.length > 0);
  const priorityActions = priorities.length > 0
    ? priorities
    : ["業務別テンプレート整備と効果測定の強化を継続する"];
  const issues = answers
    .filter((answer) => answer.risk >= 70 || answer.adoption <= 30)
    .map((answer) => `${answer.question}: ${answer.answer}`);
  const judgement = scoreBand(adoptionScore);
  const riskLevel = riskBand(riskScore);
  const recommendation =
    adoptionScore <= 30
      ? "まずはAI利用ルールと社員研修から始めることを推奨します。"
      : riskScore >= 61
        ? "クライアント情報・個人情報の入力禁止ルールと利用申請フローの整備を優先してください。"
        : adoptionScore >= 81 && riskScore <= 30
          ? "業務別テンプレート整備と効果測定の強化を推奨します。"
          : "申請、ログ、レビューの運用を標準化し、月次で改善してください。";

  await prisma.assessment.create({
    data: {
      organizationId: user.organizationId,
      category: "AI導入自動診断",
      score: adoptionScore,
      adoptionScore,
      riskScore,
      riskLevel,
      judgement,
      answers,
      issues: issues.length > 0 ? issues.join("\n") : "重大な未整備項目はありません。",
      priorityActions: priorityActions.join("\n"),
      note: `${judgement} / ${riskLevel}`,
      recommendation,
      createdById: user.id,
    },
  });
  refresh();
}

export async function createRoadmapFromAssessment(formData: FormData) {
  const user = await requireUser();
  assertAdmin(user.role);

  const assessment = await prisma.assessment.findUnique({
    where: {
      id: text(formData, "assessmentId"),
      organizationId: user.organizationId,
    },
  });

  if (!assessment) {
    throw new Error("診断結果が見つかりません。");
  }

  const answers = toDiagnosisAnswers(assessment.answers);
  const candidates = buildRoadmapCandidates(
    answers,
    assessment.adoptionScore || assessment.score,
  );
  const existingItems = await prisma.roadmapItem.findMany({
    where: { organizationId: user.organizationId },
    select: { title: true },
  });
  const existingTitles = new Set(existingItems.map((item) => item.title));
  const newItems = candidates.filter((candidate) => !existingTitles.has(candidate.title));

  if (newItems.length > 0) {
    await prisma.roadmapItem.createMany({
      data: newItems.map((item) => ({
        organizationId: user.organizationId,
        title: item.title,
        phase: item.phase,
        owner: item.owner,
        status: RoadmapStatus.PLANNED,
        impact: item.impact,
      })),
    });
  }

  await writeAuditLog({
    organizationId: user.organizationId,
    userId: user.id,
    action: "ROADMAP_GENERATED_FROM_ASSESSMENT",
    resourceType: "assessment",
    resourceId: assessment.id,
    detail: `${assessment.category} からロードマップを ${newItems.length} 件作成しました。`,
  });

  refresh();
}

export async function updateAssessment(formData: FormData) {
  const user = await requireUser();
  assertAdmin(user.role);

  await prisma.assessment.update({
    where: { id: text(formData, "id"), organizationId: user.organizationId },
    data: {
      category: text(formData, "category"),
      score: numberValue(formData, "score"),
      note: text(formData, "note"),
      recommendation: text(formData, "recommendation"),
    },
  });
  refresh();
}

export async function createWorkflow(formData: FormData) {
  const user = await requireUser();
  assertAdmin(user.role);

  await prisma.workflowInventory.create({
    data: {
      organizationId: user.organizationId,
      department: text(formData, "department"),
      taskName: text(formData, "taskName"),
      campaignContext: text(formData, "campaignContext"),
      currentHours: numberValue(formData, "currentHours"),
      monthlyVolume: numberValue(formData, "monthlyVolume"),
      aiOpportunity: text(formData, "aiOpportunity"),
      riskNotes: text(formData, "riskNotes"),
      priority: text(formData, "priority"),
      createdById: user.id,
    },
  });
  refresh();
}

export async function updateWorkflow(formData: FormData) {
  const user = await requireUser();
  assertAdmin(user.role);

  await prisma.workflowInventory.update({
    where: { id: text(formData, "id"), organizationId: user.organizationId },
    data: {
      department: text(formData, "department"),
      taskName: text(formData, "taskName"),
      campaignContext: text(formData, "campaignContext"),
      currentHours: numberValue(formData, "currentHours"),
      monthlyVolume: numberValue(formData, "monthlyVolume"),
      aiOpportunity: text(formData, "aiOpportunity"),
      riskNotes: text(formData, "riskNotes"),
      priority: text(formData, "priority"),
    },
  });
  refresh();
}

export async function createRoadmapItem(formData: FormData) {
  const user = await requireUser();
  assertAdmin(user.role);

  await prisma.roadmapItem.create({
    data: {
      organizationId: user.organizationId,
      title: text(formData, "title"),
      phase: text(formData, "phase"),
      owner: text(formData, "owner"),
      dueDate: optionalDate(formData, "dueDate"),
      status: text(formData, "status") as RoadmapStatus,
      impact: text(formData, "impact"),
    },
  });
  refresh();
}

export async function updateRoadmapItem(formData: FormData) {
  const user = await requireUser();
  assertAdmin(user.role);

  await prisma.roadmapItem.update({
    where: { id: text(formData, "id"), organizationId: user.organizationId },
    data: {
      title: text(formData, "title"),
      phase: text(formData, "phase"),
      owner: text(formData, "owner"),
      dueDate: optionalDate(formData, "dueDate"),
      status: text(formData, "status") as RoadmapStatus,
      impact: text(formData, "impact"),
    },
  });
  refresh();
}

export async function createTool(formData: FormData) {
  const user = await requireUser();
  assertAdmin(user.role);

  const tool = await prisma.aiTool.create({
    data: {
      organizationId: user.organizationId,
      name: text(formData, "name"),
      vendor: text(formData, "vendor"),
      category: text(formData, "category"),
      approved: boolValue(formData, "approved"),
      useCases: text(formData, "useCases"),
      riskLevel: text(formData, "riskLevel") as RiskLevel,
      conditions: text(formData, "conditions"),
    },
  });
  await writeAuditLog({
    organizationId: user.organizationId,
    userId: user.id,
    action: "AI_TOOL_CREATED",
    resourceType: "ai_tool",
    resourceId: tool.id,
    detail: `${tool.name} をAIツール台帳に登録しました。`,
  });
  refresh();
}

export async function updateTool(formData: FormData) {
  const user = await requireUser();
  assertAdmin(user.role);

  const tool = await prisma.aiTool.update({
    where: { id: text(formData, "id"), organizationId: user.organizationId },
    data: {
      name: text(formData, "name"),
      vendor: text(formData, "vendor"),
      category: text(formData, "category"),
      approved: boolValue(formData, "approved"),
      useCases: text(formData, "useCases"),
      riskLevel: text(formData, "riskLevel") as RiskLevel,
      conditions: text(formData, "conditions"),
    },
  });
  await writeAuditLog({
    organizationId: user.organizationId,
    userId: user.id,
    action: "AI_TOOL_UPDATED",
    resourceType: "ai_tool",
    resourceId: tool.id,
    detail: `${tool.name} のAIツール台帳を更新しました。`,
  });
  refresh();
}

export async function createPolicyRule(formData: FormData) {
  const user = await requireUser();
  assertAdmin(user.role);

  const rule = await prisma.policyRule.create({
    data: {
      organizationId: user.organizationId,
      title: text(formData, "title"),
      category: text(formData, "category"),
      body: text(formData, "body"),
      severity: text(formData, "severity") as RiskLevel,
    },
  });
  await writeAuditLog({
    organizationId: user.organizationId,
    userId: user.id,
    action: "POLICY_RULE_CREATED",
    resourceType: "policy_rule",
    resourceId: rule.id,
    detail: `${rule.title} を社内AI利用ルールに登録しました。`,
  });
  refresh();
}

export async function updatePolicyRule(formData: FormData) {
  const user = await requireUser();
  assertAdmin(user.role);

  const rule = await prisma.policyRule.update({
    where: { id: text(formData, "id"), organizationId: user.organizationId },
    data: {
      title: text(formData, "title"),
      category: text(formData, "category"),
      body: text(formData, "body"),
      severity: text(formData, "severity") as RiskLevel,
    },
  });
  await writeAuditLog({
    organizationId: user.organizationId,
    userId: user.id,
    action: "POLICY_RULE_UPDATED",
    resourceType: "policy_rule",
    resourceId: rule.id,
    detail: `${rule.title} の社内AI利用ルールを更新しました。`,
  });
  refresh();
}

export async function createClient(formData: FormData) {
  const user = await requireUser();
  assertAdmin(user.role);

  await prisma.client.create({
    data: {
      organizationId: user.organizationId,
      name: text(formData, "name"),
      industry: text(formData, "industry"),
      notes: text(formData, "notes"),
    },
  });
  refresh();
}

export async function updateClient(formData: FormData) {
  const user = await requireUser();
  assertAdmin(user.role);

  await prisma.client.update({
    where: { id: text(formData, "id"), organizationId: user.organizationId },
    data: {
      name: text(formData, "name"),
      industry: text(formData, "industry"),
      notes: text(formData, "notes"),
    },
  });
  refresh();
}

export async function createProject(formData: FormData) {
  const user = await requireUser();
  assertAdmin(user.role);

  await prisma.project.create({
    data: {
      organizationId: user.organizationId,
      clientId: text(formData, "clientId"),
      name: text(formData, "name"),
      status: text(formData, "status"),
      confidentialInfo: text(formData, "confidentialInfo"),
      notes: text(formData, "notes"),
      startsOn: optionalDate(formData, "startsOn"),
      endsOn: optionalDate(formData, "endsOn"),
    },
  });
  refresh();
}

export async function updateProject(formData: FormData) {
  const user = await requireUser();
  assertAdmin(user.role);

  await prisma.project.update({
    where: { id: text(formData, "id"), organizationId: user.organizationId },
    data: {
      clientId: text(formData, "clientId"),
      name: text(formData, "name"),
      status: text(formData, "status"),
      confidentialInfo: text(formData, "confidentialInfo"),
      notes: text(formData, "notes"),
      startsOn: optionalDate(formData, "startsOn"),
      endsOn: optionalDate(formData, "endsOn"),
    },
  });
  refresh();
}

export async function createTemplate(formData: FormData) {
  const user = await requireUser();
  assertAdmin(user.role);

  await prisma.promptTemplate.create({
    data: {
      organizationId: user.organizationId,
      title: text(formData, "title"),
      workflow: text(formData, "workflow"),
      category: text(formData, "category"),
      body: text(formData, "body"),
      caution: text(formData, "caution"),
      owner: text(formData, "owner"),
    },
  });
  refresh();
}

export async function updateTemplate(formData: FormData) {
  const user = await requireUser();
  assertAdmin(user.role);

  await prisma.promptTemplate.update({
    where: { id: text(formData, "id"), organizationId: user.organizationId },
    data: {
      title: text(formData, "title"),
      workflow: text(formData, "workflow"),
      category: text(formData, "category"),
      body: text(formData, "body"),
      caution: text(formData, "caution"),
      owner: text(formData, "owner"),
    },
  });
  refresh();
}

export async function createTraining(formData: FormData) {
  const user = await requireUser();
  assertAdmin(user.role);
  const requiredFor = text(formData, "requiredFor");

  await prisma.trainingCourse.create({
    data: {
      organizationId: user.organizationId,
      title: text(formData, "title"),
      description: text(formData, "description"),
      requiredFor: requiredFor ? (requiredFor as Role) : null,
    },
  });
  refresh();
}

export async function updateTraining(formData: FormData) {
  const user = await requireUser();
  assertAdmin(user.role);
  const requiredFor = text(formData, "requiredFor");

  await prisma.trainingCourse.update({
    where: { id: text(formData, "id"), organizationId: user.organizationId },
    data: {
      title: text(formData, "title"),
      description: text(formData, "description"),
      requiredFor: requiredFor ? (requiredFor as Role) : null,
    },
  });
  refresh();
}

export async function updateTrainingCompletion(formData: FormData) {
  const user = await requireUser();
  const courseId = text(formData, "courseId");
  const targetUserId =
    user.role === "ADMIN" ? text(formData, "userId") || user.id : user.id;
  const status = text(formData, "status") as TrainingStatus;

  await prisma.trainingCompletion.upsert({
    where: {
      userId_courseId: {
        userId: targetUserId,
        courseId,
      },
    },
    create: {
      userId: targetUserId,
      courseId,
      status,
      completedAt: status === "COMPLETED" ? new Date() : null,
    },
    update: {
      status,
      completedAt: status === "COMPLETED" ? new Date() : null,
    },
  });
  refresh();
}

export async function createUsageRequest(formData: FormData) {
  const user = await requireUser();

  const request = await prisma.usageRequest.create({
    data: {
      organizationId: user.organizationId,
      applicantId: user.id,
      toolId: optionalId(formData, "toolId"),
      projectId: optionalId(formData, "projectId"),
      title: text(formData, "title"),
      purpose: text(formData, "purpose"),
      dataCategory: text(formData, "dataCategory"),
      clientCheck: boolValue(formData, "clientCheck"),
      legalCheck: boolValue(formData, "legalCheck"),
      copyrightCheck: boolValue(formData, "copyrightCheck"),
    },
  });
  await writeAuditLog({
    organizationId: user.organizationId,
    userId: user.id,
    action: "USAGE_REQUEST_CREATED",
    resourceType: "usage_request",
    resourceId: request.id,
    detail: `${request.title} のAI利用申請を作成しました。`,
  });
  refresh();
}

export async function reviewUsageRequest(formData: FormData) {
  const user = await requireUser();
  assertAdmin(user.role);
  const status = text(formData, "status") as RequestStatus;

  const request = await prisma.usageRequest.update({
    where: { id: text(formData, "id"), organizationId: user.organizationId },
    data: {
      status,
      reviewedById: user.id,
      rejectionReason: status === "REJECTED" ? text(formData, "rejectionReason") : null,
    },
  });
  await writeAuditLog({
    organizationId: user.organizationId,
    userId: user.id,
    action:
      status === "APPROVED"
        ? "USAGE_REQUEST_APPROVED"
        : status === "REJECTED"
          ? "USAGE_REQUEST_REJECTED"
          : "USAGE_REQUEST_REVIEW_UPDATED",
    resourceType: "usage_request",
    resourceId: request.id,
    detail: `${request.title} の申請ステータスを ${status} に更新しました。`,
  });
  refresh();
}

export async function createUsageLog(formData: FormData) {
  const user = await requireUser();
  const requestId = optionalId(formData, "requestId");
  const request = requestId
    ? await prisma.usageRequest.findUnique({
        where: { id: requestId },
        include: { project: true, tool: true },
      })
    : null;

  if (request) {
    if (request.organizationId !== user.organizationId || request.status !== "APPROVED") {
      throw new Error("承認済みのAI利用申請のみ利用ログに紐づけできます。");
    }
    if (user.role !== "ADMIN" && request.applicantId !== user.id) {
      throw new Error("自分の承認済み申請のみ利用ログに紐づけできます。");
    }
  }

  const log = await prisma.usageLog.create({
    data: {
      organizationId: user.organizationId,
      userId: user.id,
      requestId,
      toolId: optionalId(formData, "toolId") ?? request?.toolId ?? null,
      projectId: optionalId(formData, "projectId") ?? request?.projectId ?? null,
      templateId: optionalId(formData, "templateId"),
      workType: text(formData, "workType"),
      usagePurpose: text(formData, "usagePurpose") || request?.purpose || "",
      inputDataCategory: text(formData, "inputDataCategory") || request?.dataCategory || "",
      description: text(formData, "description"),
      outputDestination: text(formData, "outputDestination"),
      minutesSaved: numberValue(formData, "minutesSaved"),
      qualityScore: numberValue(formData, "qualityScore", 3),
      humanReviewed: boolValue(formData, "humanReviewed"),
      riskIncident: boolValue(formData, "riskIncident"),
      riskMemo: text(formData, "riskMemo"),
    },
  });
  await writeAuditLog({
    organizationId: user.organizationId,
    userId: user.id,
    action: "USAGE_LOG_CREATED",
    resourceType: "usage_log",
    resourceId: log.id,
    detail: `${log.workType} のAI利用ログを作成しました。`,
  });
  refresh();
}

export async function updateUsageLog(formData: FormData) {
  const user = await requireUser();
  const id = text(formData, "id");
  const existing = await prisma.usageLog.findUnique({ where: { id } });

  if (!existing || existing.organizationId !== user.organizationId) {
    throw new Error("対象の利用ログが見つかりません。");
  }
  if (user.role !== "ADMIN" && existing.userId !== user.id) {
    throw new Error("自分の利用ログのみ編集できます。");
  }

  await prisma.usageLog.update({
    where: { id },
    data: {
      requestId: optionalId(formData, "requestId"),
      toolId: optionalId(formData, "toolId"),
      projectId: optionalId(formData, "projectId"),
      templateId: optionalId(formData, "templateId"),
      workType: text(formData, "workType"),
      usagePurpose: text(formData, "usagePurpose"),
      inputDataCategory: text(formData, "inputDataCategory"),
      description: text(formData, "description"),
      outputDestination: text(formData, "outputDestination"),
      minutesSaved: numberValue(formData, "minutesSaved"),
      qualityScore: numberValue(formData, "qualityScore", 3),
      humanReviewed: boolValue(formData, "humanReviewed"),
      riskIncident: boolValue(formData, "riskIncident"),
      riskMemo: text(formData, "riskMemo"),
    },
  });
  await writeAuditLog({
    organizationId: user.organizationId,
    userId: user.id,
    action: "USAGE_LOG_UPDATED",
    resourceType: "usage_log",
    resourceId: id,
    detail: `${text(formData, "workType")} のAI利用ログを更新しました。`,
  });
  refresh();
}

export async function createCreativeReview(formData: FormData) {
  const user = await requireUser();
  const title = text(formData, "title");
  const contentType = text(formData, "contentType");
  const originalText = text(formData, "originalText");
  const clientId = optionalId(formData, "clientId");
  const projectId = optionalId(formData, "projectId");
  const allowedContentTypes = new Set([
    "ad_copy",
    "lp",
    "sns",
    "video_script",
    "banner_text",
    "other",
  ]);

  if (!title || !originalText) {
    throw new Error("タイトルとチェック対象テキストを入力してください。");
  }
  if (!allowedContentTypes.has(contentType)) {
    throw new Error("広告表現チェックの種別が不正です。");
  }

  const [client, project] = await Promise.all([
    clientId ? prisma.client.findUnique({ where: { id: clientId } }) : null,
    projectId ? prisma.project.findUnique({ where: { id: projectId } }) : null,
  ]);

  if (clientId && (!client || client.organizationId !== user.organizationId)) {
    throw new Error("対象のクライアントが見つかりません。");
  }
  if (projectId && (!project || project.organizationId !== user.organizationId)) {
    throw new Error("対象の案件が見つかりません。");
  }
  if (clientId && project && project.clientId !== clientId) {
    throw new Error("クライアントと案件の組み合わせが一致しません。");
  }

  const findings = detectCreativeFindings(originalText);
  const review = await prisma.creativeReview.create({
    data: {
      organizationId: user.organizationId,
      userId: user.id,
      clientId: clientId ?? project?.clientId ?? null,
      projectId,
      title,
      contentType,
      originalText,
      overallRiskLevel: overallCreativeRisk(findings),
      status: "draft",
      humanReviewed: false,
      findings: {
        create: findings.map((finding) => ({
          organizationId: user.organizationId,
          ...finding,
        })),
      },
    },
  });

  await writeAuditLog({
    organizationId: user.organizationId,
    userId: user.id,
    action: "CREATIVE_REVIEW_CREATED",
    resourceType: "creative_review",
    resourceId: review.id,
    detail: `${title} の広告表現チェックを保存しました。`,
  });
  refresh();
}

export async function updateCreativeReviewStatus(formData: FormData) {
  const user = await requireUser();
  assertAdmin(user.role);
  const id = text(formData, "id");
  const status = text(formData, "status");
  const allowedStatuses = new Set(["draft", "reviewed", "approved", "rejected"]);

  if (!allowedStatuses.has(status)) {
    throw new Error("広告表現チェックのステータスが不正です。");
  }

  const existing = await prisma.creativeReview.findUnique({ where: { id } });
  if (!existing || existing.organizationId !== user.organizationId) {
    throw new Error("対象の広告表現チェックが見つかりません。");
  }

  const humanReviewed = boolValue(formData, "humanReviewed");
  await prisma.creativeReview.update({
    where: { id },
    data: {
      status,
      humanReviewed,
      reviewerId: humanReviewed ? user.id : null,
    },
  });

  await writeAuditLog({
    organizationId: user.organizationId,
    userId: user.id,
    action: "CREATIVE_REVIEW_STATUS_UPDATED",
    resourceType: "creative_review",
    resourceId: id,
    detail: `${existing.title} の広告表現チェックを ${status} に更新しました。`,
  });
  refresh();
}

export async function deleteEntity(kind: EntityKind, id: string) {
  const user = await requireUser();

  if (kind === "request") {
    const request = await prisma.usageRequest.findUnique({ where: { id } });
    if (!request || request.organizationId !== user.organizationId) {
      throw new Error("対象の申請が見つかりません。");
    }
    if (user.role !== "ADMIN" && request.applicantId !== user.id) {
      throw new Error("自分の申請のみ削除できます。");
    }
    await prisma.usageRequest.delete({ where: { id } });
    refresh();
    return;
  }

  if (kind === "log") {
    const log = await prisma.usageLog.findUnique({ where: { id } });
    if (!log || log.organizationId !== user.organizationId) {
      throw new Error("対象の利用ログが見つかりません。");
    }
    if (user.role !== "ADMIN" && log.userId !== user.id) {
      throw new Error("自分の利用ログのみ削除できます。");
    }
    await prisma.usageLog.delete({ where: { id } });
    refresh();
    return;
  }

  if (kind === "creative_review") {
    const review = await prisma.creativeReview.findUnique({ where: { id } });
    if (!review || review.organizationId !== user.organizationId) {
      throw new Error("対象の広告表現チェックが見つかりません。");
    }
    if (user.role !== "ADMIN" && review.userId !== user.id) {
      throw new Error("自分の広告表現チェックのみ削除できます。");
    }
    await prisma.creativeReview.delete({ where: { id } });
    refresh();
    return;
  }

  assertAdmin(user.role);

  switch (kind) {
    case "assessment":
      await prisma.assessment.delete({ where: { id, organizationId: user.organizationId } });
      break;
    case "workflow":
      await prisma.workflowInventory.delete({ where: { id, organizationId: user.organizationId } });
      break;
    case "roadmap":
      await prisma.roadmapItem.delete({ where: { id, organizationId: user.organizationId } });
      break;
    case "tool":
      {
        const tool = await prisma.aiTool.delete({ where: { id, organizationId: user.organizationId } });
        await writeAuditLog({
          organizationId: user.organizationId,
          userId: user.id,
          action: "AI_TOOL_DELETED",
          resourceType: "ai_tool",
          resourceId: id,
          detail: `${tool.name} をAIツール台帳から削除しました。`,
        });
      }
      break;
    case "policy":
      {
        const rule = await prisma.policyRule.delete({ where: { id, organizationId: user.organizationId } });
        await writeAuditLog({
          organizationId: user.organizationId,
          userId: user.id,
          action: "POLICY_RULE_DELETED",
          resourceType: "policy_rule",
          resourceId: id,
          detail: `${rule.title} を社内AI利用ルールから削除しました。`,
        });
      }
      break;
    case "client":
      await prisma.client.delete({ where: { id, organizationId: user.organizationId } });
      break;
    case "project":
      await prisma.project.delete({ where: { id, organizationId: user.organizationId } });
      break;
    case "template":
      await prisma.promptTemplate.delete({ where: { id, organizationId: user.organizationId } });
      break;
    case "training":
      await prisma.trainingCourse.delete({ where: { id, organizationId: user.organizationId } });
      break;
  }

  refresh();
}
