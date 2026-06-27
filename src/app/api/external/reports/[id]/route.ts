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

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const auth = await requireExternalApiKey(request, "read:reports");
  if (!auth.ok) {
    return NextResponse.json({ ok: false, message: auth.message }, { status: auth.status });
  }

  const { id } = await params;
  const snapshot = await prisma.reportSnapshot.findFirst({
    where: {
      organizationId: auth.key.organizationId,
      status: "published",
      OR: [{ id }, { shareToken: id }],
    },
  });

  if (!snapshot || (snapshot.expiresAt && snapshot.expiresAt < new Date())) {
    return NextResponse.json({ ok: false, message: "Report not found" }, { status: 404 });
  }
  await prisma.auditLog.create({
    data: {
      organizationId: auth.key.organizationId,
      action: "EXTERNAL_REPORT_VIEWED",
      resourceType: "report_snapshot",
      resourceId: snapshot.id,
      detail: `${auth.key.name} で共有レポート ${snapshot.title} を外部APIから参照しました。`,
      afterData: auditData({
        apiKeyId: auth.key.id,
        keyPrefix: auth.key.keyPrefix,
        reportSnapshotId: snapshot.id,
        shareToken: snapshot.shareToken,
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
    report: serializeSnapshot(snapshot),
  });
}
