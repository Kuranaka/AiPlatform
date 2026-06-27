import { NextResponse } from "next/server";

import { requireExternalApiKey } from "@/lib/external-api";
import { prisma } from "@/lib/prisma";

function auditData(value: unknown) {
  return JSON.parse(JSON.stringify(value));
}

function requestIp(request: Request) {
  return request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || request.headers.get("x-real-ip");
}

function serializeProject(project: {
  id: string;
  clientId: string;
  name: string;
  status: string;
  confidentialInfo: string;
  notes: string;
  startsOn: Date | null;
  endsOn: Date | null;
  createdAt: Date;
  updatedAt: Date;
  client: { id: string; name: string; industry: string };
}) {
  return {
    id: project.id,
    clientId: project.clientId,
    name: project.name,
    status: project.status,
    confidentialInfo: project.confidentialInfo,
    notes: project.notes,
    startsOn: project.startsOn?.toISOString() ?? null,
    endsOn: project.endsOn?.toISOString() ?? null,
    client: project.client,
    createdAt: project.createdAt.toISOString(),
    updatedAt: project.updatedAt.toISOString(),
  };
}

export async function GET(request: Request) {
  const auth = await requireExternalApiKey(request, "read:clients");
  if (!auth.ok) {
    return NextResponse.json({ ok: false, message: auth.message }, { status: auth.status });
  }

  const url = new URL(request.url);
  const limit = Math.min(Math.max(Number(url.searchParams.get("limit") ?? 100), 1), 100);
  const clientId = url.searchParams.get("clientId")?.trim();
  const status = url.searchParams.get("status")?.trim();
  const q = url.searchParams.get("q")?.trim();

  const projects = await prisma.project.findMany({
    where: {
      organizationId: auth.key.organizationId,
      ...(clientId ? { clientId } : {}),
      ...(status ? { status } : {}),
      ...(q ? { name: { contains: q, mode: "insensitive" } } : {}),
    },
    include: {
      client: { select: { id: true, name: true, industry: true } },
    },
    orderBy: { updatedAt: "desc" },
    take: limit,
  });

  await prisma.auditLog.create({
    data: {
      organizationId: auth.key.organizationId,
      action: "EXTERNAL_PROJECTS_LISTED",
      resourceType: "external_api",
      resourceId: auth.key.id,
      detail: `${auth.key.name} で案件一覧APIを参照しました。`,
      afterData: auditData({
        apiKeyId: auth.key.id,
        keyPrefix: auth.key.keyPrefix,
        limit,
        clientId: clientId || null,
        status: status || null,
        q: q || null,
        resultCount: projects.length,
      }),
      ipAddress: requestIp(request),
      userAgent: request.headers.get("user-agent"),
    },
  });

  return NextResponse.json({
    ok: true,
    organization: { id: auth.key.organizationId, name: auth.key.organization.name },
    projects: projects.map(serializeProject),
  });
}
