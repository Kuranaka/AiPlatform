import { RiskLevel } from "@prisma/client";
import { NextResponse } from "next/server";

import { requireExternalApiKey } from "@/lib/external-api";
import { prisma } from "@/lib/prisma";

function auditData(value: unknown) {
  return JSON.parse(JSON.stringify(value));
}

function requestIp(request: Request) {
  return request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || request.headers.get("x-real-ip");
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

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireExternalApiKey(request, "read:policies");
  if (!auth.ok) {
    return NextResponse.json({ ok: false, message: auth.message }, { status: auth.status });
  }

  const { id } = await params;
  const policy = await prisma.policyRule.findFirst({
    where: { id, organizationId: auth.key.organizationId },
  });
  if (!policy) {
    return NextResponse.json({ ok: false, message: "Policy rule not found" }, { status: 404 });
  }

  await prisma.auditLog.create({
    data: {
      organizationId: auth.key.organizationId,
      action: "EXTERNAL_POLICY_RULE_VIEWED",
      resourceType: "policy_rule",
      resourceId: policy.id,
      detail: `${auth.key.name} で社内AI利用ルール詳細APIを参照しました。`,
      afterData: auditData({
        apiKeyId: auth.key.id,
        keyPrefix: auth.key.keyPrefix,
        policyRuleId: policy.id,
      }),
      ipAddress: requestIp(request),
      userAgent: request.headers.get("user-agent"),
    },
  });

  return NextResponse.json({
    ok: true,
    organization: { id: auth.key.organizationId, name: auth.key.organization.name },
    policy: serializePolicy(policy),
  });
}
