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
  client: { id: string; name: string; industry: string; notes: string };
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

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireExternalApiKey(request, "read:clients");
  if (!auth.ok) {
    return NextResponse.json({ ok: false, message: auth.message }, { status: auth.status });
  }

  const { id } = await params;
  const project = await prisma.project.findFirst({
    where: {
      id,
      organizationId: auth.key.organizationId,
    },
    include: {
      client: { select: { id: true, name: true, industry: true, notes: true } },
    },
  });

  if (!project) {
    return NextResponse.json({ ok: false, message: "Project not found" }, { status: 404 });
  }

  await prisma.auditLog.create({
    data: {
      organizationId: auth.key.organizationId,
      action: "EXTERNAL_PROJECT_VIEWED",
      resourceType: "project",
      resourceId: project.id,
      detail: `${auth.key.name} で案件詳細APIを参照しました。`,
      afterData: auditData({
        apiKeyId: auth.key.id,
        keyPrefix: auth.key.keyPrefix,
        projectId: project.id,
        clientId: project.clientId,
      }),
      ipAddress: requestIp(request),
      userAgent: request.headers.get("user-agent"),
    },
  });

  return NextResponse.json({
    ok: true,
    organization: { id: auth.key.organizationId, name: auth.key.organization.name },
    project: serializeProject(project),
  });
}
