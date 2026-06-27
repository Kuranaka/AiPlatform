import { RequestStatus, RiskLevel, Role, type Prisma } from "@prisma/client";
import { NextResponse } from "next/server";

import { requireExternalApiKey } from "@/lib/external-api";
import { prisma } from "@/lib/prisma";

const reviewerNotificationRoles = [Role.OWNER, Role.ADMIN, Role.MANAGER, Role.REVIEWER];

type UsageLogBody = {
  userId?: unknown;
  userEmail?: unknown;
  requestId?: unknown;
  toolId?: unknown;
  projectId?: unknown;
  templateId?: unknown;
  workType?: unknown;
  usagePurpose?: unknown;
  inputDataCategory?: unknown;
  description?: unknown;
  outputDestination?: unknown;
  minutesSaved?: unknown;
  qualityScore?: unknown;
  humanReviewed?: unknown;
  riskIncident?: unknown;
  riskMemo?: unknown;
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

function boolValue(value: unknown) {
  return value === true || value === "true" || value === "1" || value === 1;
}

function numberValue(value: unknown, fallback = 0) {
  const number = typeof value === "number" ? value : Number(value);
  return Number.isFinite(number) ? Math.max(0, Math.round(number)) : fallback;
}

function qualityScoreValue(value: unknown) {
  const number = numberValue(value, 3);
  return Math.min(Math.max(number, 1), 5);
}

async function parseBody(request: Request) {
  try {
    return (await request.json()) as UsageLogBody;
  } catch {
    return null;
  }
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

function serializeLog(log: {
  id: string;
  workType: string;
  usagePurpose: string;
  inputDataCategory: string;
  description: string;
  outputDestination: string;
  minutesSaved: number;
  qualityScore: number;
  humanReviewed: boolean;
  riskIncident: boolean;
  riskMemo: string;
  createdAt: Date;
  updatedAt: Date;
  user: { id: string; name: string; email: string };
  request: { id: string; title: string; status: RequestStatus } | null;
  tool: { id: string; name: string; vendor: string; riskLevel: RiskLevel } | null;
  project: { id: string; name: string; client: { id: string; name: string } } | null;
  template: { id: string; title: string } | null;
}) {
  return {
    id: log.id,
    workType: log.workType,
    usagePurpose: log.usagePurpose,
    inputDataCategory: log.inputDataCategory,
    description: log.description,
    outputDestination: log.outputDestination,
    minutesSaved: log.minutesSaved,
    qualityScore: log.qualityScore,
    humanReviewed: log.humanReviewed,
    riskIncident: log.riskIncident,
    riskMemo: log.riskMemo,
    user: log.user,
    request: log.request,
    tool: log.tool,
    project: log.project,
    template: log.template,
    createdAt: log.createdAt.toISOString(),
    updatedAt: log.updatedAt.toISOString(),
  };
}

function parseDate(value: string | null) {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

export async function GET(request: Request) {
  const auth = await requireExternalApiKey(request, "read:usage_logs");
  if (!auth.ok) {
    return NextResponse.json({ ok: false, message: auth.message }, { status: auth.status });
  }

  const url = new URL(request.url);
  const limit = Math.min(Math.max(Number(url.searchParams.get("limit") ?? 50), 1), 100);
  const userId = url.searchParams.get("userId")?.trim();
  const projectId = url.searchParams.get("projectId")?.trim();
  const toolId = url.searchParams.get("toolId")?.trim();
  const templateId = url.searchParams.get("templateId")?.trim();
  const riskIncident = url.searchParams.get("riskIncident");
  const humanReviewed = url.searchParams.get("humanReviewed");
  const periodStart = parseDate(url.searchParams.get("periodStart"));
  const periodEnd = parseDate(url.searchParams.get("periodEnd"));

  const logs = await prisma.usageLog.findMany({
    where: {
      organizationId: auth.key.organizationId,
      ...(userId ? { userId } : {}),
      ...(projectId ? { projectId } : {}),
      ...(toolId ? { toolId } : {}),
      ...(templateId ? { templateId } : {}),
      ...(riskIncident === "true" ? { riskIncident: true } : riskIncident === "false" ? { riskIncident: false } : {}),
      ...(humanReviewed === "true" ? { humanReviewed: true } : humanReviewed === "false" ? { humanReviewed: false } : {}),
      ...(periodStart || periodEnd
        ? {
            createdAt: {
              ...(periodStart ? { gte: periodStart } : {}),
              ...(periodEnd ? { lte: periodEnd } : {}),
            },
          }
        : {}),
    },
    include: {
      user: { select: { id: true, name: true, email: true } },
      request: { select: { id: true, title: true, status: true } },
      tool: { select: { id: true, name: true, vendor: true, riskLevel: true } },
      project: { select: { id: true, name: true, client: { select: { id: true, name: true } } } },
      template: { select: { id: true, title: true } },
    },
    orderBy: { createdAt: "desc" },
    take: limit,
  });

  await prisma.auditLog.create({
    data: {
      organizationId: auth.key.organizationId,
      action: "EXTERNAL_USAGE_LOGS_LISTED",
      resourceType: "external_api",
      resourceId: auth.key.id,
      detail: `${auth.key.name} でAI利用ログ一覧APIを参照しました。`,
      afterData: auditData({
        apiKeyId: auth.key.id,
        keyPrefix: auth.key.keyPrefix,
        limit,
        userId: userId || null,
        projectId: projectId || null,
        toolId: toolId || null,
        templateId: templateId || null,
        riskIncident: riskIncident || null,
        humanReviewed: humanReviewed || null,
        periodStart,
        periodEnd,
        resultCount: logs.length,
      }),
      ipAddress: requestIp(request),
      userAgent: request.headers.get("user-agent"),
    },
  });

  return NextResponse.json({
    ok: true,
    organization: { id: auth.key.organizationId, name: auth.key.organization.name },
    usageLogs: logs.map(serializeLog),
  });
}

export async function POST(request: Request) {
  const auth = await requireExternalApiKey(request, "write:usage_logs");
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
    select: { id: true, name: true, email: true, organizationId: true },
  });
  if (!user) {
    return NextResponse.json({ ok: false, message: "User not found in API key organization" }, { status: 404 });
  }

  const requestId = optionalText(body.requestId);
  const usageRequest = requestId
    ? await prisma.usageRequest.findFirst({
        where: { id: requestId, organizationId: auth.key.organizationId },
        include: { tool: true, project: true },
      })
    : null;
  if (requestId && !usageRequest) {
    return NextResponse.json({ ok: false, message: "Usage request not found" }, { status: 404 });
  }
  if (usageRequest && usageRequest.status !== RequestStatus.APPROVED) {
    return NextResponse.json({ ok: false, message: "Only approved usage requests can be linked" }, { status: 400 });
  }
  if (usageRequest && usageRequest.applicantId !== user.id) {
    return NextResponse.json({ ok: false, message: "Usage request applicant must match log user" }, { status: 400 });
  }

  const toolId = optionalText(body.toolId) ?? usageRequest?.toolId ?? null;
  const projectId = optionalText(body.projectId) ?? usageRequest?.projectId ?? null;
  const templateId = optionalText(body.templateId);

  const [tool, project, template] = await Promise.all([
    toolId ? prisma.aiTool.findFirst({ where: { id: toolId, organizationId: auth.key.organizationId } }) : null,
    projectId ? prisma.project.findFirst({ where: { id: projectId, organizationId: auth.key.organizationId } }) : null,
    templateId
      ? prisma.promptTemplate.findFirst({ where: { id: templateId, organizationId: auth.key.organizationId } })
      : null,
  ]);
  if (toolId && !tool) return NextResponse.json({ ok: false, message: "AI tool not found" }, { status: 404 });
  if (projectId && !project) return NextResponse.json({ ok: false, message: "Project not found" }, { status: 404 });
  if (templateId && !template) {
    return NextResponse.json({ ok: false, message: "Prompt template not found" }, { status: 404 });
  }

  const workType = text(body.workType);
  const description = text(body.description);
  const outputDestination = text(body.outputDestination);
  if (!workType || !description || !outputDestination) {
    return NextResponse.json(
      { ok: false, message: "workType, description, and outputDestination are required" },
      { status: 400 },
    );
  }

  const log = await prisma.usageLog.create({
    data: {
      organizationId: auth.key.organizationId,
      userId: user.id,
      requestId: usageRequest?.id ?? null,
      toolId,
      projectId,
      templateId,
      workType,
      usagePurpose: text(body.usagePurpose) || usageRequest?.purpose || "",
      inputDataCategory: text(body.inputDataCategory) || usageRequest?.dataCategory || "",
      description,
      outputDestination,
      minutesSaved: numberValue(body.minutesSaved),
      qualityScore: qualityScoreValue(body.qualityScore),
      humanReviewed: boolValue(body.humanReviewed),
      riskIncident: boolValue(body.riskIncident),
      riskMemo: text(body.riskMemo),
    },
    include: {
      user: { select: { id: true, name: true, email: true } },
      request: { select: { id: true, title: true, status: true } },
      tool: { select: { id: true, name: true, vendor: true, riskLevel: true } },
      project: { select: { id: true, name: true, client: { select: { id: true, name: true } } } },
      template: { select: { id: true, title: true } },
    },
  });

  await prisma.auditLog.create({
    data: {
      organizationId: auth.key.organizationId,
      userId: user.id,
      action: "EXTERNAL_USAGE_LOG_CREATED",
      resourceType: "usage_log",
      resourceId: log.id,
      detail: `${auth.key.name} でAI利用ログを外部APIから作成しました。`,
      afterData: auditData({
        apiKeyId: auth.key.id,
        keyPrefix: auth.key.keyPrefix,
        usageLogId: log.id,
        userId: user.id,
        requestId: log.request?.id ?? null,
        toolId,
        projectId,
        templateId,
        riskIncident: log.riskIncident,
        humanReviewed: log.humanReviewed,
      }),
      ipAddress: requestIp(request),
      userAgent: request.headers.get("user-agent"),
    },
  });

  const reviewerIds = await reviewerRecipientIds(auth.key.organizationId, user.id);
  if (log.riskIncident || log.tool?.riskLevel === RiskLevel.HIGH) {
    await createNotifications({
      organizationId: auth.key.organizationId,
      userIds: reviewerIds,
      type: "usage_log_high_risk_created",
      title: "高リスクのAI利用ログが登録されました",
      body: `${user.name} の ${log.workType} の利用ログが外部APIから登録されました。リスクメモと入力データ種別を確認してください。`,
      actionHref: "#logs",
    });
  }
  if (!log.humanReviewed) {
    await createNotifications({
      organizationId: auth.key.organizationId,
      userIds: reviewerIds,
      type: "usage_log_human_review_missing",
      title: "人間レビュー未実施のAI利用ログがあります",
      body: `${user.name} の ${log.workType} の利用ログは人間レビュー未実施です。`,
      actionHref: "#logs",
    });
  }

  return NextResponse.json(
    {
      ok: true,
      organization: { id: auth.key.organizationId, name: auth.key.organization.name },
      usageLog: serializeLog(log),
    },
    { status: 201 },
  );
}
