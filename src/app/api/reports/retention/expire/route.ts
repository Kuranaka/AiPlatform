import crypto from "node:crypto";

import { NextResponse } from "next/server";

import { prisma } from "@/lib/prisma";

type ExpireBody = {
  organizationId?: string;
  limit?: number;
  dryRun?: boolean;
};

function secretFromRequest(request: Request) {
  const authorization = request.headers.get("authorization") ?? "";
  if (authorization.toLowerCase().startsWith("bearer ")) {
    return authorization.slice("bearer ".length).trim();
  }
  return request.headers.get("x-notification-dispatch-secret")?.trim() ?? "";
}

function timingSafeStringEqual(left: string, right: string) {
  const leftBuffer = Buffer.from(left);
  const rightBuffer = Buffer.from(right);
  return leftBuffer.length === rightBuffer.length && crypto.timingSafeEqual(leftBuffer, rightBuffer);
}

function auditData(value: unknown) {
  return JSON.parse(JSON.stringify(value));
}

function retentionCutoff(retentionDays: number) {
  return new Date(Date.now() - retentionDays * 24 * 60 * 60 * 1000);
}

async function organizationIds(organizationId?: string) {
  if (organizationId) {
    const organization = await prisma.organization.findUnique({
      where: { id: organizationId },
      select: { id: true },
    });
    return organization ? [organization.id] : [];
  }
  const organizations = await prisma.organization.findMany({
    select: { id: true },
    orderBy: { createdAt: "asc" },
  });
  return organizations.map((organization) => organization.id);
}

async function expireForOrganization({
  organizationId,
  limit,
  dryRun,
}: {
  organizationId: string;
  limit: number;
  dryRun: boolean;
}) {
  const organization = await prisma.organization.findUnique({
    where: { id: organizationId },
    select: { id: true, name: true, dataRetentionDays: true },
  });

  if (!organization) {
    return { organizationId, status: "skipped", expiredCount: 0, candidates: [] };
  }

  const cutoff = retentionCutoff(organization.dataRetentionDays);
  const now = new Date();
  const candidates = await prisma.reportSnapshot.findMany({
    where: {
      organizationId,
      status: "published",
      OR: [
        { createdAt: { lt: cutoff } },
        { expiresAt: { lt: now } },
      ],
    },
    orderBy: { createdAt: "asc" },
    take: limit,
  });

  if (dryRun) {
    return {
      organizationId,
      status: "dry_run",
      retentionDays: organization.dataRetentionDays,
      cutoff,
      expiredCount: 0,
      candidates: candidates.map((snapshot) => ({
        id: snapshot.id,
        title: snapshot.title,
        createdAt: snapshot.createdAt,
        expiresAt: snapshot.expiresAt,
      })),
    };
  }

  const expired = [];
  for (const snapshot of candidates) {
    const updated = await prisma.reportSnapshot.update({
      where: { id: snapshot.id, organizationId },
      data: { status: "expired" },
    });
    await prisma.auditLog.create({
      data: {
        organizationId,
        action: "REPORT_SNAPSHOT_EXPIRED_BY_RETENTION",
        resourceType: "report_snapshot",
        resourceId: snapshot.id,
        detail: `${organization.name} の保持方針に基づき共有レポート ${snapshot.title} を失効しました。`,
        beforeData: auditData({
          id: snapshot.id,
          title: snapshot.title,
          status: snapshot.status,
          createdAt: snapshot.createdAt,
          expiresAt: snapshot.expiresAt,
        }),
        afterData: auditData({
          id: updated.id,
          title: updated.title,
          status: updated.status,
          createdAt: updated.createdAt,
          expiresAt: updated.expiresAt,
        }),
      },
    });
    expired.push({ id: updated.id, title: updated.title });
  }

  return {
    organizationId,
    status: "expired",
    retentionDays: organization.dataRetentionDays,
    cutoff,
    expiredCount: expired.length,
    candidates: expired,
  };
}

export async function POST(request: Request) {
  const expectedSecret = process.env.NOTIFICATION_DISPATCH_SECRET;
  if (!expectedSecret) {
    return NextResponse.json(
      { ok: false, message: "NOTIFICATION_DISPATCH_SECRET is not configured" },
      { status: 503 },
    );
  }

  const providedSecret = secretFromRequest(request);
  if (!providedSecret || !timingSafeStringEqual(providedSecret, expectedSecret)) {
    return NextResponse.json({ ok: false, message: "Invalid dispatch secret" }, { status: 401 });
  }

  const body = (await request.json().catch(() => ({}))) as ExpireBody;
  const ids = await organizationIds(body.organizationId);
  const limit = Math.min(Math.max(Math.round(Number(body.limit ?? 100)), 1), 500);
  const dryRun = body.dryRun === true;
  const results = [];

  for (const organizationId of ids) {
    results.push(await expireForOrganization({ organizationId, limit, dryRun }));
  }

  return NextResponse.json({ ok: true, dryRun, results });
}
