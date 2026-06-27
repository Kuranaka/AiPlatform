import { Role, type Prisma } from "@prisma/client";
import { NextResponse } from "next/server";

import { requireExternalApiKey } from "@/lib/external-api";
import { prisma } from "@/lib/prisma";

const allowedContentTypes = new Set(["ad_copy", "lp", "sns", "video_script", "banner_text", "other"]);
const reviewerNotificationRoles = [Role.OWNER, Role.ADMIN, Role.MANAGER, Role.REVIEWER];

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
    keyword: "医師も認め",
    category: "権威付け表現",
    severity: "high",
    reason: "専門家の推薦・関与を示す表現は根拠と表示条件の確認が必要です。",
    suggestedRevision: "推薦の事実、範囲、所属や表記可否を確認してください。",
  },
  {
    keyword: "専門家推薦",
    category: "権威付け表現",
    severity: "high",
    reason: "権威付け表現として、推薦の実在性や根拠確認が必要になる可能性があります。",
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
    reason: "疾病の治療を示す表現は薬機法上の確認を強く推奨します。",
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
] as const;

type CreativeReviewBody = {
  userId?: unknown;
  userEmail?: unknown;
  clientId?: unknown;
  projectId?: unknown;
  title?: unknown;
  contentType?: unknown;
  originalText?: unknown;
};

function auditData(value: unknown): Prisma.InputJsonValue {
  return JSON.parse(JSON.stringify(value)) as Prisma.InputJsonValue;
}

function requestIp(request: Request) {
  return request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || request.headers.get("x-real-ip");
}

function text(value: unknown) {
  return typeof value === "string" ? value.trim() : "";
}

function optionalText(value: unknown) {
  const normalized = text(value);
  return normalized || null;
}

async function parseBody(request: Request) {
  try {
    return (await request.json()) as CreativeReviewBody;
  } catch {
    return null;
  }
}

function detectCreativeFindings(originalText: string) {
  const normalized = originalText.toLowerCase();
  const seen = new Set<string>();

  return creativeReviewRules
    .filter((rule) => normalized.includes(rule.keyword.toLowerCase()))
    .filter((rule) => {
      const key = `${rule.keyword}:${rule.category}`;
      if (seen.has(key)) return false;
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

async function reviewerRecipientIds(organizationId: string, excludeUserId?: string) {
  const recipients = await prisma.user.findMany({
    where: {
      organizationId,
      role: { in: reviewerNotificationRoles },
      ...(excludeUserId ? { id: { not: excludeUserId } } : {}),
    },
    select: { id: true },
  });
  return recipients.map((recipient) => recipient.id);
}

function notificationEventTypeMatches(config: string, type: string) {
  const normalized = config
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);
  return normalized.length === 0 || normalized.includes("all") || normalized.includes(type);
}

async function createNotifications({
  organizationId,
  userIds,
  type,
  title,
  body,
  actionHref,
}: {
  organizationId: string;
  userIds: string[];
  type: string;
  title: string;
  body: string;
  actionHref?: string;
}) {
  const uniqueUserIds = Array.from(new Set(userIds));
  if (uniqueUserIds.length === 0) return;

  const channels = await prisma.notificationChannel.findMany({
    where: { organizationId, enabled: true },
  });
  const matchingChannels = channels.filter((channel) => notificationEventTypeMatches(channel.eventTypes, type));

  for (const userId of uniqueUserIds) {
    const notification = await prisma.notification.create({
      data: { organizationId, userId, type, title, body, actionHref },
    });
    if (matchingChannels.length > 0) {
      await prisma.notificationDelivery.createMany({
        data: matchingChannels.map((channel) => ({
          organizationId,
          notificationId: notification.id,
          notificationChannelId: channel.id,
          channelType: channel.channelType,
          status: "queued",
          payload: {
            notificationId: notification.id,
            userId,
            type,
            title,
            body,
            actionHref,
            target: channel.target,
          },
        })),
      });
    }
  }
}

function serializeReview(review: {
  id: string;
  title: string;
  contentType: string;
  originalText: string;
  overallRiskLevel: string;
  status: string;
  humanReviewed: boolean;
  createdAt: Date;
  updatedAt: Date;
  user: { id: string; name: string; email: string };
  reviewer: { id: string; name: string; email: string } | null;
  client: { id: string; name: string; industry: string } | null;
  project: { id: string; name: string; status: string } | null;
  findings: Array<{
    id: string;
    matchedText: string;
    category: string;
    severity: string;
    reason: string;
    suggestedRevision: string;
    requiresHumanReview: boolean;
  }>;
}) {
  return {
    id: review.id,
    title: review.title,
    contentType: review.contentType,
    originalText: review.originalText,
    overallRiskLevel: review.overallRiskLevel,
    status: review.status,
    humanReviewed: review.humanReviewed,
    user: review.user,
    reviewer: review.reviewer,
    client: review.client,
    project: review.project,
    findings: review.findings,
    createdAt: review.createdAt.toISOString(),
    updatedAt: review.updatedAt.toISOString(),
    disclaimer: "本機能は法的判断を行うものではありません。最終判断は専門担当者が行ってください。",
  };
}

export async function GET(request: Request) {
  const auth = await requireExternalApiKey(request, "read:creative_reviews");
  if (!auth.ok) {
    return NextResponse.json({ ok: false, message: auth.message }, { status: auth.status });
  }

  const url = new URL(request.url);
  const limit = Math.min(Math.max(Number(url.searchParams.get("limit") ?? 50), 1), 100);
  const risk = url.searchParams.get("risk")?.trim().toLowerCase();
  const status = url.searchParams.get("status")?.trim().toLowerCase();

  const reviews = await prisma.creativeReview.findMany({
    where: {
      organizationId: auth.key.organizationId,
      ...(risk ? { overallRiskLevel: risk } : {}),
      ...(status ? { status } : {}),
    },
    include: {
      user: { select: { id: true, name: true, email: true } },
      reviewer: { select: { id: true, name: true, email: true } },
      client: { select: { id: true, name: true, industry: true } },
      project: { select: { id: true, name: true, status: true } },
      findings: true,
    },
    orderBy: { createdAt: "desc" },
    take: limit,
  });

  await prisma.auditLog.create({
    data: {
      organizationId: auth.key.organizationId,
      action: "EXTERNAL_CREATIVE_REVIEWS_LISTED",
      resourceType: "external_api",
      resourceId: auth.key.id,
      detail: `${auth.key.name} で広告表現チェック一覧APIを参照しました。`,
      afterData: auditData({
        apiKeyId: auth.key.id,
        keyPrefix: auth.key.keyPrefix,
        limit,
        risk: risk || null,
        status: status || null,
        resultCount: reviews.length,
      }),
      ipAddress: requestIp(request),
      userAgent: request.headers.get("user-agent"),
    },
  });

  return NextResponse.json({
    ok: true,
    organization: { id: auth.key.organizationId, name: auth.key.organization.name },
    creativeReviews: reviews.map(serializeReview),
  });
}

export async function POST(request: Request) {
  const auth = await requireExternalApiKey(request, "write:creative_reviews");
  if (!auth.ok) {
    return NextResponse.json({ ok: false, message: auth.message }, { status: auth.status });
  }

  const body = await parseBody(request);
  if (!body) {
    return NextResponse.json({ ok: false, message: "Invalid JSON body" }, { status: 400 });
  }

  const userId = optionalText(body.userId);
  const userEmail = optionalText(body.userEmail)?.toLowerCase() ?? null;
  if (!userId && !userEmail) {
    return NextResponse.json({ ok: false, message: "userId or userEmail is required" }, { status: 400 });
  }

  const user = await prisma.user.findFirst({
    where: {
      organizationId: auth.key.organizationId,
      ...(userId ? { id: userId } : { email: userEmail ?? "" }),
    },
    select: { id: true, name: true, email: true },
  });
  if (!user) {
    return NextResponse.json({ ok: false, message: "User not found in API key organization" }, { status: 404 });
  }

  const title = text(body.title);
  const contentType = text(body.contentType);
  const originalText = text(body.originalText);
  if (!title || !originalText) {
    return NextResponse.json({ ok: false, message: "title and originalText are required" }, { status: 400 });
  }
  if (!allowedContentTypes.has(contentType)) {
    return NextResponse.json({ ok: false, message: "Unsupported contentType" }, { status: 400 });
  }

  const clientId = optionalText(body.clientId);
  const projectId = optionalText(body.projectId);
  const [client, project] = await Promise.all([
    clientId ? prisma.client.findFirst({ where: { id: clientId, organizationId: auth.key.organizationId } }) : null,
    projectId ? prisma.project.findFirst({ where: { id: projectId, organizationId: auth.key.organizationId } }) : null,
  ]);
  if (clientId && !client) return NextResponse.json({ ok: false, message: "Client not found" }, { status: 404 });
  if (projectId && !project) return NextResponse.json({ ok: false, message: "Project not found" }, { status: 404 });
  if (clientId && project && project.clientId !== clientId) {
    return NextResponse.json({ ok: false, message: "Client and project do not match" }, { status: 400 });
  }

  const findings = detectCreativeFindings(originalText);
  const review = await prisma.creativeReview.create({
    data: {
      organizationId: auth.key.organizationId,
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
          organizationId: auth.key.organizationId,
          ...finding,
        })),
      },
    },
    include: {
      user: { select: { id: true, name: true, email: true } },
      reviewer: { select: { id: true, name: true, email: true } },
      client: { select: { id: true, name: true, industry: true } },
      project: { select: { id: true, name: true, status: true } },
      findings: true,
    },
  });

  await prisma.auditLog.create({
    data: {
      organizationId: auth.key.organizationId,
      userId: user.id,
      action: "EXTERNAL_CREATIVE_REVIEW_CREATED",
      resourceType: "creative_review",
      resourceId: review.id,
      detail: `${auth.key.name} で広告表現チェックを外部APIから作成しました。`,
      afterData: auditData({
        apiKeyId: auth.key.id,
        keyPrefix: auth.key.keyPrefix,
        creativeReviewId: review.id,
        userId: user.id,
        clientId: review.client?.id ?? null,
        projectId: review.project?.id ?? null,
        overallRiskLevel: review.overallRiskLevel,
        findingCount: review.findings.length,
      }),
      ipAddress: requestIp(request),
      userAgent: request.headers.get("user-agent"),
    },
  });

  if (findings.some((finding) => finding.requiresHumanReview)) {
    await createNotifications({
      organizationId: auth.key.organizationId,
      userIds: await reviewerRecipientIds(auth.key.organizationId, user.id),
      type: "creative_review_human_review_recommended",
      title: "広告表現チェックの人間レビューが推奨されています",
      body: `「${review.title}」に${findings.length}件の確認候補があります。法的判断ではなく、専門担当者の確認を推奨します。`,
      actionHref: "#creative-reviews",
    });
  }

  return NextResponse.json(
    {
      ok: true,
      organization: { id: auth.key.organizationId, name: auth.key.organization.name },
      creativeReview: serializeReview(review),
    },
    { status: 201 },
  );
}
