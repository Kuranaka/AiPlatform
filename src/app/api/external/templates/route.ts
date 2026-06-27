import { NextResponse } from "next/server";

import { requireExternalApiKey } from "@/lib/external-api";
import { prisma } from "@/lib/prisma";

function auditData(value: unknown) {
  return JSON.parse(JSON.stringify(value));
}

function requestIp(request: Request) {
  return request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || request.headers.get("x-real-ip");
}

function serializeTemplate(template: {
  id: string;
  title: string;
  workflow: string;
  category: string;
  body: string;
  caution: string;
  owner: string;
  createdAt: Date;
  updatedAt: Date;
}) {
  return {
    id: template.id,
    title: template.title,
    workflow: template.workflow,
    category: template.category,
    body: template.body,
    caution: template.caution,
    owner: template.owner,
    createdAt: template.createdAt.toISOString(),
    updatedAt: template.updatedAt.toISOString(),
  };
}

export async function GET(request: Request) {
  const auth = await requireExternalApiKey(request, "read:templates");
  if (!auth.ok) {
    return NextResponse.json({ ok: false, message: auth.message }, { status: auth.status });
  }

  const url = new URL(request.url);
  const limit = Math.min(Math.max(Number(url.searchParams.get("limit") ?? 50), 1), 100);
  const category = url.searchParams.get("category")?.trim();
  const q = url.searchParams.get("q")?.trim();

  const templates = await prisma.promptTemplate.findMany({
    where: {
      organizationId: auth.key.organizationId,
      ...(category ? { category } : {}),
      ...(q
        ? {
            OR: [
              { title: { contains: q, mode: "insensitive" } },
              { workflow: { contains: q, mode: "insensitive" } },
              { category: { contains: q, mode: "insensitive" } },
            ],
          }
        : {}),
    },
    orderBy: [{ workflow: "asc" }, { title: "asc" }],
    take: limit,
  });

  await prisma.auditLog.create({
    data: {
      organizationId: auth.key.organizationId,
      action: "EXTERNAL_TEMPLATES_LISTED",
      resourceType: "external_api",
      resourceId: auth.key.id,
      detail: `${auth.key.name} でプロンプトテンプレート一覧APIを参照しました。`,
      afterData: auditData({
        apiKeyId: auth.key.id,
        keyPrefix: auth.key.keyPrefix,
        limit,
        category: category || null,
        q: q || null,
        resultCount: templates.length,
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
    templates: templates.map(serializeTemplate),
  });
}
