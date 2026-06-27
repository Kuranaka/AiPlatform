import { NextResponse } from "next/server";

import { requireExternalApiKey } from "@/lib/external-api";
import { prisma } from "@/lib/prisma";

function auditData(value: unknown) {
  return JSON.parse(JSON.stringify(value));
}

function requestIp(request: Request) {
  return request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || request.headers.get("x-real-ip");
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
  user: { id: string; name: string; email: string; department: string };
  request: { id: string; title: string; status: string } | null;
  tool: { id: string; name: string; vendor: string; category: string; riskLevel: string } | null;
  project: { id: string; name: string; status: string; client: { id: string; name: string } } | null;
  template: { id: string; title: string; workflow: string; category: string } | null;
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

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireExternalApiKey(request, "read:usage_logs");
  if (!auth.ok) {
    return NextResponse.json({ ok: false, message: auth.message }, { status: auth.status });
  }

  const { id } = await params;
  const log = await prisma.usageLog.findFirst({
    where: { id, organizationId: auth.key.organizationId },
    include: {
      user: { select: { id: true, name: true, email: true, department: true } },
      request: { select: { id: true, title: true, status: true } },
      tool: { select: { id: true, name: true, vendor: true, category: true, riskLevel: true } },
      project: { select: { id: true, name: true, status: true, client: { select: { id: true, name: true } } } },
      template: { select: { id: true, title: true, workflow: true, category: true } },
    },
  });

  if (!log) {
    return NextResponse.json({ ok: false, message: "Usage log not found" }, { status: 404 });
  }

  await prisma.auditLog.create({
    data: {
      organizationId: auth.key.organizationId,
      action: "EXTERNAL_USAGE_LOG_VIEWED",
      resourceType: "usage_log",
      resourceId: log.id,
      detail: `${auth.key.name} でAI利用ログ詳細APIを参照しました。`,
      afterData: auditData({
        apiKeyId: auth.key.id,
        keyPrefix: auth.key.keyPrefix,
        usageLogId: log.id,
      }),
      ipAddress: requestIp(request),
      userAgent: request.headers.get("user-agent"),
    },
  });

  return NextResponse.json({
    ok: true,
    organization: { id: auth.key.organizationId, name: auth.key.organization.name },
    usageLog: serializeLog(log),
  });
}
