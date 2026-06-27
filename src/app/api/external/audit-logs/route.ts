import { NextResponse } from "next/server";

import { requireExternalApiKey } from "@/lib/external-api";
import { prisma } from "@/lib/prisma";

function auditData(value: unknown) {
  return JSON.parse(JSON.stringify(value));
}

function requestIp(request: Request) {
  return request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || request.headers.get("x-real-ip");
}

function parseDate(value: string | null) {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

function serializeAuditLog(log: {
  id: string;
  action: string;
  resourceType: string;
  resourceId: string | null;
  detail: string;
  beforeData: unknown;
  afterData: unknown;
  ipAddress: string | null;
  userAgent: string | null;
  createdAt: Date;
  user: { id: string; name: string; email: string; role: string } | null;
}) {
  return {
    id: log.id,
    action: log.action,
    resourceType: log.resourceType,
    resourceId: log.resourceId,
    detail: log.detail,
    beforeData: log.beforeData,
    afterData: log.afterData,
    ipAddress: log.ipAddress,
    userAgent: log.userAgent,
    user: log.user,
    createdAt: log.createdAt.toISOString(),
  };
}

export async function GET(request: Request) {
  const auth = await requireExternalApiKey(request, "read:audit_logs");
  if (!auth.ok) {
    return NextResponse.json({ ok: false, message: auth.message }, { status: auth.status });
  }

  const url = new URL(request.url);
  const limit = Math.min(Math.max(Number(url.searchParams.get("limit") ?? 100), 1), 100);
  const action = url.searchParams.get("action")?.trim();
  const resourceType = url.searchParams.get("resourceType")?.trim();
  const resourceId = url.searchParams.get("resourceId")?.trim();
  const userId = url.searchParams.get("userId")?.trim();
  const periodStart = parseDate(url.searchParams.get("periodStart"));
  const periodEnd = parseDate(url.searchParams.get("periodEnd"));

  const logs = await prisma.auditLog.findMany({
    where: {
      organizationId: auth.key.organizationId,
      ...(action ? { action } : {}),
      ...(resourceType ? { resourceType } : {}),
      ...(resourceId ? { resourceId } : {}),
      ...(userId ? { userId } : {}),
      ...(periodStart || periodEnd
        ? {
            createdAt: {
              ...(periodStart ? { gte: periodStart } : {}),
              ...(periodEnd ? { lte: periodEnd } : {}),
            },
          }
        : {}),
    },
    include: { user: { select: { id: true, name: true, email: true, role: true } } },
    orderBy: { createdAt: "desc" },
    take: limit,
  });

  await prisma.auditLog.create({
    data: {
      organizationId: auth.key.organizationId,
      action: "EXTERNAL_AUDIT_LOGS_LISTED",
      resourceType: "external_api",
      resourceId: auth.key.id,
      detail: `${auth.key.name} で監査ログAPIを参照しました。`,
      afterData: auditData({
        apiKeyId: auth.key.id,
        keyPrefix: auth.key.keyPrefix,
        limit,
        action: action || null,
        resourceType: resourceType || null,
        resourceId: resourceId || null,
        userId: userId || null,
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
    auditLogs: logs.map(serializeAuditLog),
  });
}
