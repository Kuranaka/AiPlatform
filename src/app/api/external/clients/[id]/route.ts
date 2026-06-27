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
    confidentialInfo: string;
    notes: string;
    startsOn: Date | null;
    endsOn: Date | null;
    createdAt: Date;
    updatedAt: Date;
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
      confidentialInfo: project.confidentialInfo,
      notes: project.notes,
      startsOn: project.startsOn?.toISOString() ?? null,
      endsOn: project.endsOn?.toISOString() ?? null,
      createdAt: project.createdAt.toISOString(),
      updatedAt: project.updatedAt.toISOString(),
    })),
    createdAt: client.createdAt.toISOString(),
    updatedAt: client.updatedAt.toISOString(),
  };
}

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireExternalApiKey(request, "read:clients");
  if (!auth.ok) {
    return NextResponse.json({ ok: false, message: auth.message }, { status: auth.status });
  }

  const { id } = await params;
  const client = await prisma.client.findFirst({
    where: {
      id,
      organizationId: auth.key.organizationId,
    },
    include: {
      projects: { orderBy: { updatedAt: "desc" } },
    },
  });

  if (!client) {
    return NextResponse.json({ ok: false, message: "Client not found" }, { status: 404 });
  }

  await prisma.auditLog.create({
    data: {
      organizationId: auth.key.organizationId,
      action: "EXTERNAL_CLIENT_VIEWED",
      resourceType: "client",
      resourceId: client.id,
      detail: `${auth.key.name} でクライアント詳細APIを参照しました。`,
      afterData: auditData({
        apiKeyId: auth.key.id,
        keyPrefix: auth.key.keyPrefix,
        clientId: client.id,
        projectCount: client.projects.length,
      }),
      ipAddress: requestIp(request),
      userAgent: request.headers.get("user-agent"),
    },
  });

  return NextResponse.json({
    ok: true,
    organization: { id: auth.key.organizationId, name: auth.key.organization.name },
    client: serializeClient(client),
  });
}
