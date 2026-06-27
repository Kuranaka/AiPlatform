import { NextResponse } from "next/server";

import { requireExternalApiKey } from "@/lib/external-api";
import { prisma } from "@/lib/prisma";

function auditData(value: unknown) {
  return JSON.parse(JSON.stringify(value));
}

function requestIp(request: Request) {
  return request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || request.headers.get("x-real-ip");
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

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireExternalApiKey(request, "read:creative_reviews");
  if (!auth.ok) {
    return NextResponse.json({ ok: false, message: auth.message }, { status: auth.status });
  }

  const { id } = await params;
  const review = await prisma.creativeReview.findFirst({
    where: {
      id,
      organizationId: auth.key.organizationId,
    },
    include: {
      user: { select: { id: true, name: true, email: true } },
      reviewer: { select: { id: true, name: true, email: true } },
      client: { select: { id: true, name: true, industry: true } },
      project: { select: { id: true, name: true, status: true } },
      findings: true,
    },
  });

  if (!review) {
    return NextResponse.json({ ok: false, message: "Creative review not found" }, { status: 404 });
  }

  await prisma.auditLog.create({
    data: {
      organizationId: auth.key.organizationId,
      action: "EXTERNAL_CREATIVE_REVIEW_VIEWED",
      resourceType: "creative_review",
      resourceId: review.id,
      detail: `${auth.key.name} で広告表現チェック詳細APIを参照しました。`,
      afterData: auditData({
        apiKeyId: auth.key.id,
        keyPrefix: auth.key.keyPrefix,
        creativeReviewId: review.id,
        overallRiskLevel: review.overallRiskLevel,
        findingCount: review.findings.length,
      }),
      ipAddress: requestIp(request),
      userAgent: request.headers.get("user-agent"),
    },
  });

  return NextResponse.json({
    ok: true,
    organization: { id: auth.key.organizationId, name: auth.key.organization.name },
    creativeReview: serializeReview(review),
  });
}
