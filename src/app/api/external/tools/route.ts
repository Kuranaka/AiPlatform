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

export async function GET(request: Request) {
  const auth = await requireExternalApiKey(request, "read:tools");
  if (!auth.ok) {
    return NextResponse.json({ ok: false, message: auth.message }, { status: auth.status });
  }

  const url = new URL(request.url);
  const limit = Math.min(Math.max(Number(url.searchParams.get("limit") ?? 100), 1), 100);
  const approved = url.searchParams.get("approved");
  const category = url.searchParams.get("category")?.trim();
  const riskLevel = normalizeRisk(url.searchParams.get("riskLevel"));
  const q = url.searchParams.get("q")?.trim();

  const tools = await prisma.aiTool.findMany({
    where: {
      organizationId: auth.key.organizationId,
      ...(approved === "true" ? { approved: true } : approved === "false" ? { approved: false } : {}),
      ...(category ? { category } : {}),
      ...(riskLevel ? { riskLevel } : {}),
      ...(q
        ? {
            OR: [
              { name: { contains: q, mode: "insensitive" } },
              { vendor: { contains: q, mode: "insensitive" } },
              { category: { contains: q, mode: "insensitive" } },
            ],
          }
        : {}),
    },
    orderBy: [{ approved: "desc" }, { name: "asc" }],
    take: limit,
  });

  await prisma.auditLog.create({
    data: {
      organizationId: auth.key.organizationId,
      action: "EXTERNAL_AI_TOOLS_LISTED",
      resourceType: "external_api",
      resourceId: auth.key.id,
      detail: `${auth.key.name} でAIツール台帳APIを参照しました。`,
      afterData: auditData({
        apiKeyId: auth.key.id,
        keyPrefix: auth.key.keyPrefix,
        limit,
        approved: approved || null,
        category: category || null,
        riskLevel,
        q: q || null,
        resultCount: tools.length,
      }),
      ipAddress: requestIp(request),
      userAgent: request.headers.get("user-agent"),
    },
  });

  return NextResponse.json({
    ok: true,
    organization: { id: auth.key.organizationId, name: auth.key.organization.name },
    tools: tools.map(serializeTool),
  });
}
