import { NextResponse } from "next/server";

import { requireExternalApiKey } from "@/lib/external-api";
import { prisma } from "@/lib/prisma";

function auditData(value: unknown) {
  return JSON.parse(JSON.stringify(value));
}

function requestIp(request: Request) {
  return request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || request.headers.get("x-real-ip");
}

function serializeClient(client: {
  id: string;
  name: string;
  industry: string;
  notes: string;
  createdAt: Date;
  updatedAt: Date;
  projects: Array<{
    id: string;
    name: string;
    status: string;
    startsOn: Date | null;
    endsOn: Date | null;
  }>;
}) {
  return {
    id: client.id,
    name: client.name,
    industry: client.industry,
    notes: client.notes,
    projects: client.projects.map((project) => ({
      id: project.id,
      name: project.name,
      status: project.status,
      startsOn: project.startsOn?.toISOString() ?? null,
      endsOn: project.endsOn?.toISOString() ?? null,
    })),
    createdAt: client.createdAt.toISOString(),
    updatedAt: client.updatedAt.toISOString(),
  };
}

export async function GET(request: Request) {
  const auth = await requireExternalApiKey(request, "read:clients");
  if (!auth.ok) {
    return NextResponse.json({ ok: false, message: auth.message }, { status: auth.status });
  }

  const url = new URL(request.url);
  const limit = Math.min(Math.max(Number(url.searchParams.get("limit") ?? 100), 1), 100);
  const q = url.searchParams.get("q")?.trim();
  const includeProjects = url.searchParams.get("includeProjects") !== "false";

  const clients = await prisma.client.findMany({
    where: {
      organizationId: auth.key.organizationId,
      ...(q
        ? {
            OR: [
              { name: { contains: q, mode: "insensitive" } },
              { industry: { contains: q, mode: "insensitive" } },
            ],
          }
        : {}),
    },
    include: {
      projects: {
        select: { id: true, name: true, status: true, startsOn: true, endsOn: true },
        orderBy: { updatedAt: "desc" },
      },
    },
    orderBy: { name: "asc" },
    take: limit,
  });

  await prisma.auditLog.create({
    data: {
      organizationId: auth.key.organizationId,
      action: "EXTERNAL_CLIENTS_LISTED",
      resourceType: "external_api",
      resourceId: auth.key.id,
      detail: `${auth.key.name} でクライアント一覧APIを参照しました。`,
      afterData: auditData({
        apiKeyId: auth.key.id,
        keyPrefix: auth.key.keyPrefix,
        limit,
        q: q || null,
        includeProjects,
        resultCount: clients.length,
      }),
      ipAddress: requestIp(request),
      userAgent: request.headers.get("user-agent"),
    },
  });

  return NextResponse.json({
    ok: true,
    organization: { id: auth.key.organizationId, name: auth.key.organization.name },
    clients: clients.map((client) => serializeClient({ ...client, projects: includeProjects ? client.projects : [] })),
  });
}
