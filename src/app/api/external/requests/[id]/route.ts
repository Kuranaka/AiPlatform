import { RequestStatus } from "@prisma/client";
import { NextResponse } from "next/server";

import { requireExternalApiKey } from "@/lib/external-api";
import { prisma } from "@/lib/prisma";

function auditData(value: unknown) {
  return JSON.parse(JSON.stringify(value));
}

function requestIp(request: Request) {
  return request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || request.headers.get("x-real-ip");
}

function serializeRequest(usageRequest: {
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
  tool: { id: string; name: string; vendor: string; category: string; riskLevel: string } | null;
  project: { id: string; name: string; status: string; client: { id: string; name: string; industry: string } } | null;
}) {
  return {
    id: usageRequest.id,
    title: usageRequest.title,
    purpose: usageRequest.purpose,
    dataCategory: usageRequest.dataCategory,
    checks: {
      client: usageRequest.clientCheck,
      legal: usageRequest.legalCheck,
      copyright: usageRequest.copyrightCheck,
    },
    status: usageRequest.status,
    rejectionReason: usageRequest.rejectionReason,
    applicant: usageRequest.applicant,
    reviewedBy: usageRequest.reviewedBy,
    tool: usageRequest.tool,
    project: usageRequest.project,
    createdAt: usageRequest.createdAt.toISOString(),
    updatedAt: usageRequest.updatedAt.toISOString(),
  };
}

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireExternalApiKey(request, "read:requests");
  if (!auth.ok) {
    return NextResponse.json({ ok: false, message: auth.message }, { status: auth.status });
  }

  const { id } = await params;
  const usageRequest = await prisma.usageRequest.findFirst({
    where: {
      id,
      organizationId: auth.key.organizationId,
    },
    include: {
      applicant: { select: { id: true, name: true, email: true } },
      reviewedBy: { select: { id: true, name: true, email: true } },
      tool: { select: { id: true, name: true, vendor: true, category: true, riskLevel: true } },
      project: {
        select: {
          id: true,
          name: true,
          status: true,
          client: { select: { id: true, name: true, industry: true } },
        },
      },
    },
  });

  if (!usageRequest) {
    return NextResponse.json({ ok: false, message: "Usage request not found" }, { status: 404 });
  }

  await prisma.auditLog.create({
    data: {
      organizationId: auth.key.organizationId,
      action: "EXTERNAL_USAGE_REQUEST_VIEWED",
      resourceType: "usage_request",
      resourceId: usageRequest.id,
      detail: `${auth.key.name} でAI利用申請詳細APIを参照しました。`,
      afterData: auditData({
        apiKeyId: auth.key.id,
        keyPrefix: auth.key.keyPrefix,
        requestId: usageRequest.id,
        status: usageRequest.status,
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
    request: serializeRequest(usageRequest),
  });
}
