import { RequestStatus, Role, type Prisma } from "@prisma/client";
import { NextResponse } from "next/server";

import { requireExternalApiKey } from "@/lib/external-api";
import { prisma } from "@/lib/prisma";

const allowedStatuses = new Set(Object.values(RequestStatus));
const reviewerNotificationRoles = [Role.OWNER, Role.ADMIN, Role.MANAGER, Role.REVIEWER];

type UsageRequestBody = {
  applicantId?: unknown;
  applicantEmail?: unknown;
  toolId?: unknown;
  projectId?: unknown;
  title?: unknown;
  purpose?: unknown;
  dataCategory?: unknown;
  clientCheck?: unknown;
  legalCheck?: unknown;
  copyrightCheck?: unknown;
};

function auditData(value: unknown): Prisma.InputJsonValue {
  return JSON.parse(JSON.stringify(value)) as Prisma.InputJsonValue;
}

function requestIp(request: Request) {
  return request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || request.headers.get("x-real-ip");
}

function normalizeStatus(value: string | null) {
  if (!value) return null;
  const status = value.trim().toUpperCase();
  return allowedStatuses.has(status as RequestStatus) ? (status as RequestStatus) : null;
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

async function parseBody(request: Request) {
  try {
    return (await request.json()) as UsageRequestBody;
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

function serializeRequest(request: {
  id: string;
  title: string;
  purpose: string;
  dataCategory: string;
  clientCheck: boolean;
  legalCheck: boolean;
  copyrightCheck: boolean;
  status: RequestStatus;
  rejectionReason: string | null;
  createdAt: Date;
  updatedAt: Date;
  applicant: { id: string; name: string; email: string };
  reviewedBy: { id: string; name: string; email: string } | null;
  tool: { id: string; name: string; vendor: string } | null;
  project: { id: string; name: string; client: { id: string; name: string } } | null;
}) {
  return {
    id: request.id,
    title: request.title,
    purpose: request.purpose,
    dataCategory: request.dataCategory,
    checks: {
      client: request.clientCheck,
      legal: request.legalCheck,
      copyright: request.copyrightCheck,
    },
    status: request.status,
    rejectionReason: request.rejectionReason,
    applicant: request.applicant,
    reviewedBy: request.reviewedBy,
    tool: request.tool,
    project: request.project,
    createdAt: request.createdAt.toISOString(),
    updatedAt: request.updatedAt.toISOString(),
  };
}

export async function GET(request: Request) {
  const auth = await requireExternalApiKey(request, "read:requests");
  if (!auth.ok) {
    return NextResponse.json({ ok: false, message: auth.message }, { status: auth.status });
  }

  const url = new URL(request.url);
  const limit = Math.min(Math.max(Number(url.searchParams.get("limit") ?? 50), 1), 100);
  const status = normalizeStatus(url.searchParams.get("status"));
  const requestedStatus = url.searchParams.get("status")?.trim() || null;
  if (requestedStatus && !status) {
    return NextResponse.json({ ok: false, message: "Unsupported request status" }, { status: 400 });
  }

  const requests = await prisma.usageRequest.findMany({
    where: {
      organizationId: auth.key.organizationId,
      ...(status ? { status } : {}),
    },
    include: {
      applicant: { select: { id: true, name: true, email: true } },
      reviewedBy: { select: { id: true, name: true, email: true } },
      tool: { select: { id: true, name: true, vendor: true } },
      project: {
        select: {
          id: true,
          name: true,
          client: { select: { id: true, name: true } },
        },
      },
    },
    orderBy: { createdAt: "desc" },
    take: limit,
  });

  await prisma.auditLog.create({
    data: {
      organizationId: auth.key.organizationId,
      action: "EXTERNAL_USAGE_REQUESTS_LISTED",
      resourceType: "external_api",
      resourceId: auth.key.id,
      detail: `${auth.key.name} でAI利用申請一覧APIを参照しました。`,
      afterData: auditData({
        apiKeyId: auth.key.id,
        keyPrefix: auth.key.keyPrefix,
        limit,
        status,
        resultCount: requests.length,
      }),
      ipAddress: requestIp(request),
      userAgent: request.headers.get("user-agent"),
    },
  });

  return NextResponse.json({
    ok: true,
    organization: {
      id: auth.key.organizationId,
      name: auth.key.organization.name,
    },
    requests: requests.map(serializeRequest),
  });
}

export async function POST(request: Request) {
  const auth = await requireExternalApiKey(request, "write:requests");
  if (!auth.ok) {
    return NextResponse.json({ ok: false, message: auth.message }, { status: auth.status });
  }

  const body = await parseBody(request);
  if (!body) {
    return NextResponse.json({ ok: false, message: "Invalid JSON body" }, { status: 400 });
  }

  const applicantId = optionalText(body.applicantId);
  const applicantEmail = optionalText(body.applicantEmail)?.toLowerCase() ?? null;
  if (!applicantId && !applicantEmail) {
    return NextResponse.json({ ok: false, message: "applicantId or applicantEmail is required" }, { status: 400 });
  }

  const applicant = await prisma.user.findFirst({
    where: {
      organizationId: auth.key.organizationId,
      ...(applicantId ? { id: applicantId } : { email: applicantEmail ?? "" }),
    },
    select: { id: true, name: true, email: true },
  });
  if (!applicant) {
    return NextResponse.json({ ok: false, message: "Applicant not found in API key organization" }, { status: 404 });
  }

  const toolId = optionalText(body.toolId);
  const projectId = optionalText(body.projectId);
  const [tool, project] = await Promise.all([
    toolId ? prisma.aiTool.findFirst({ where: { id: toolId, organizationId: auth.key.organizationId } }) : null,
    projectId ? prisma.project.findFirst({ where: { id: projectId, organizationId: auth.key.organizationId } }) : null,
  ]);
  if (toolId && !tool) return NextResponse.json({ ok: false, message: "AI tool not found" }, { status: 404 });
  if (projectId && !project) return NextResponse.json({ ok: false, message: "Project not found" }, { status: 404 });

  const title = text(body.title);
  const purpose = text(body.purpose);
  const dataCategory = text(body.dataCategory);
  if (!title || !purpose || !dataCategory) {
    return NextResponse.json(
      { ok: false, message: "title, purpose, and dataCategory are required" },
      { status: 400 },
    );
  }

  const usageRequest = await prisma.usageRequest.create({
    data: {
      organizationId: auth.key.organizationId,
      applicantId: applicant.id,
      toolId,
      projectId,
      title,
      purpose,
      dataCategory,
      clientCheck: boolValue(body.clientCheck),
      legalCheck: boolValue(body.legalCheck),
      copyrightCheck: boolValue(body.copyrightCheck),
    },
    include: {
      applicant: { select: { id: true, name: true, email: true } },
      reviewedBy: { select: { id: true, name: true, email: true } },
      tool: { select: { id: true, name: true, vendor: true } },
      project: {
        select: {
          id: true,
          name: true,
          client: { select: { id: true, name: true } },
        },
      },
    },
  });

  await prisma.auditLog.create({
    data: {
      organizationId: auth.key.organizationId,
      userId: applicant.id,
      action: "EXTERNAL_USAGE_REQUEST_CREATED",
      resourceType: "usage_request",
      resourceId: usageRequest.id,
      detail: `${auth.key.name} でAI利用申請を外部APIから作成しました。`,
      afterData: auditData({
        apiKeyId: auth.key.id,
        keyPrefix: auth.key.keyPrefix,
        usageRequestId: usageRequest.id,
        applicantId: applicant.id,
        toolId,
        projectId,
      }),
      ipAddress: requestIp(request),
      userAgent: request.headers.get("user-agent"),
    },
  });

  await createNotifications({
    organizationId: auth.key.organizationId,
    userIds: await reviewerRecipientIds(auth.key.organizationId, applicant.id),
    type: "usage_request_created",
    title: "AI利用申請が作成されました",
    body: `${applicant.name} が「${usageRequest.title}」を外部APIから申請しました。`,
    actionHref: "#requests",
  });

  return NextResponse.json(
    {
      ok: true,
      organization: { id: auth.key.organizationId, name: auth.key.organization.name },
      request: serializeRequest(usageRequest),
    },
    { status: 201 },
  );
}
