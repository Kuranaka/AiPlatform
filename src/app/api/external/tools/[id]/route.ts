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

function serializeTool(tool: {
  id: string;
  name: string;
  vendor: string;
  category: string;
  approved: boolean;
  useCases: string;
  riskLevel: RiskLevel;
  conditions: string;
  createdAt: Date;
  updatedAt: Date;
}) {
  return {
    id: tool.id,
    name: tool.name,
    vendor: tool.vendor,
    category: tool.category,
    approved: tool.approved,
    useCases: tool.useCases,
    riskLevel: tool.riskLevel,
    conditions: tool.conditions,
    createdAt: tool.createdAt.toISOString(),
    updatedAt: tool.updatedAt.toISOString(),
  };
}

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireExternalApiKey(request, "read:tools");
  if (!auth.ok) {
    return NextResponse.json({ ok: false, message: auth.message }, { status: auth.status });
  }

  const { id } = await params;
  const tool = await prisma.aiTool.findFirst({
    where: { id, organizationId: auth.key.organizationId },
  });
  if (!tool) {
    return NextResponse.json({ ok: false, message: "AI tool not found" }, { status: 404 });
  }

  await prisma.auditLog.create({
    data: {
      organizationId: auth.key.organizationId,
      action: "EXTERNAL_AI_TOOL_VIEWED",
      resourceType: "ai_tool",
      resourceId: tool.id,
      detail: `${auth.key.name} でAIツール詳細APIを参照しました。`,
      afterData: auditData({
        apiKeyId: auth.key.id,
        keyPrefix: auth.key.keyPrefix,
        toolId: tool.id,
      }),
      ipAddress: requestIp(request),
      userAgent: request.headers.get("user-agent"),
    },
  });

  return NextResponse.json({
    ok: true,
    organization: { id: auth.key.organizationId, name: auth.key.organization.name },
    tool: serializeTool(tool),
  });
}
