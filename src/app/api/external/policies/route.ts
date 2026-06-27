import { RiskLevel } from "@prisma/client";
import { NextResponse } from "next/server";

import { requireExternalApiKey } from "@/lib/external-api";
import { prisma } from "@/lib/prisma";

const allowedRiskLevels = new Set(Object.values(RiskLevel));

function auditData(value: unknown) {
  return JSON.parse(JSON.stringify(value));
}

function requestIp(request: Request) {
  return request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || request.headers.get("x-real-ip");
}

function normalizeRisk(value: string | null) {
  if (!value) return null;
  const risk = value.trim().toUpperCase();
  return allowedRiskLevels.has(risk as RiskLevel) ? (risk as RiskLevel) : null;
}

function serializePolicy(policy: {
  id: string;
  title: string;
  category: string;
  body: string;
  severity: RiskLevel;
  createdAt: Date;
  updatedAt: Date;
}) {
  return {
    id: policy.id,
    title: policy.title,
    category: policy.category,
    body: policy.body,
    severity: policy.severity,
    createdAt: policy.createdAt.toISOString(),
    updatedAt: policy.updatedAt.toISOString(),
  };
}

export async function GET(request: Request) {
  const auth = await requireExternalApiKey(request, "read:policies");
  if (!auth.ok) {
    return NextResponse.json({ ok: false, message: auth.message }, { status: auth.status });
  }

  const url = new URL(request.url);
  const limit = Math.min(Math.max(Number(url.searchParams.get("limit") ?? 100), 1), 100);
  const category = url.searchParams.get("category")?.trim();
  const severity = normalizeRisk(url.searchParams.get("severity"));
  const q = url.searchParams.get("q")?.trim();

  const policies = await prisma.policyRule.findMany({
    where: {
      organizationId: auth.key.organizationId,
      ...(category ? { category } : {}),
      ...(severity ? { severity } : {}),
      ...(q
        ? {
            OR: [
              { title: { contains: q, mode: "insensitive" } },
              { category: { contains: q, mode: "insensitive" } },
              { body: { contains: q, mode: "insensitive" } },
            ],
          }
        : {}),
    },
    orderBy: [{ severity: "desc" }, { updatedAt: "desc" }],
    take: limit,
  });

  await prisma.auditLog.create({
    data: {
      organizationId: auth.key.organizationId,
      action: "EXTERNAL_POLICY_RULES_LISTED",
      resourceType: "external_api",
      resourceId: auth.key.id,
      detail: `${auth.key.name} で社内AI利用ルールAPIを参照しました。`,
      afterData: auditData({
        apiKeyId: auth.key.id,
        keyPrefix: auth.key.keyPrefix,
        limit,
        category: category || null,
        severity,
        q: q || null,
        resultCount: policies.length,
      }),
      ipAddress: requestIp(request),
      userAgent: request.headers.get("user-agent"),
    },
  });

  return NextResponse.json({
    ok: true,
    organization: { id: auth.key.organizationId, name: auth.key.organization.name },
    policies: policies.map(serializePolicy),
  });
}
