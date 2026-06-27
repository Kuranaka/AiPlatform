import { NextResponse } from "next/server";

import { requireExternalApiKey } from "@/lib/external-api";
import { prisma } from "@/lib/prisma";

function auditData(value: unknown) {
  return JSON.parse(JSON.stringify(value));
}

function requestIp(request: Request) {
  return request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || request.headers.get("x-real-ip");
}

function serializeSnapshot(snapshot: {
  id: string;
  title: string;
  periodStart: Date;
  periodEnd: Date;
  hourlyRate: number;
  summary: string;
  metrics: unknown;
  breakdowns: unknown;
  suggestions: unknown;
  shareToken: string;
  accessCodeHash?: string | null;
  status: string;
  expiresAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}) {
  return {
    id: snapshot.id,
    title: snapshot.title,
    periodStart: snapshot.periodStart.toISOString(),
    periodEnd: snapshot.periodEnd.toISOString(),
    hourlyRate: snapshot.hourlyRate,
    summary: snapshot.summary,
    metrics: snapshot.metrics,
    breakdowns: snapshot.breakdowns,
    suggestions: snapshot.suggestions,
    shareUrl: `/reports/${snapshot.shareToken}`,
    accessProtected: Boolean(snapshot.accessCodeHash),
    status: snapshot.status,
    expiresAt: snapshot.expiresAt?.toISOString() ?? null,
    createdAt: snapshot.createdAt.toISOString(),
    updatedAt: snapshot.updatedAt.toISOString(),
  };
}

export async function GET(request: Request) {
  const auth = await requireExternalApiKey(request, "read:reports");
  if (!auth.ok) {
    return NextResponse.json({ ok: false, message: auth.message }, { status: auth.status });
  }

  const url = new URL(request.url);
  const limit = Math.min(Math.max(Number(url.searchParams.get("limit") ?? 20), 1), 100);
  const snapshots = await prisma.reportSnapshot.findMany({
    where: {
      organizationId: auth.key.organizationId,
      status: "published",
      OR: [{ expiresAt: null }, { expiresAt: { gt: new Date() } }],
    },
    orderBy: { createdAt: "desc" },
    take: limit,
  });
  await prisma.auditLog.create({
    data: {
      organizationId: auth.key.organizationId,
      action: "EXTERNAL_REPORTS_LISTED",
      resourceType: "external_api",
      resourceId: auth.key.id,
      detail: `${auth.key.name} で共有レポート一覧APIを参照しました。`,
      afterData: auditData({
        apiKeyId: auth.key.id,
        keyPrefix: auth.key.keyPrefix,
        limit,
        resultCount: snapshots.length,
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
    reports: snapshots.map(serializeSnapshot),
  });
}
