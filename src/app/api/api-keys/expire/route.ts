import crypto from "node:crypto";

import { NextResponse } from "next/server";

import { prisma } from "@/lib/prisma";

type ExpireApiKeysBody = {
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
    select: { id: true, name: true },
  });

  if (!organization) {
    return { organizationId, status: "skipped", expiredCount: 0, candidates: [] };
  }

  const now = new Date();
  const candidates = await prisma.apiKey.findMany({
    where: {
      organizationId,
      status: "active",
      expiresAt: { lt: now },
    },
    orderBy: { expiresAt: "asc" },
    take: limit,
  });

  if (dryRun) {
    return {
      organizationId,
      status: "dry_run",
      expiredCount: 0,
      candidates: candidates.map((key) => ({
        id: key.id,
        name: key.name,
        keyPrefix: key.keyPrefix,
        expiresAt: key.expiresAt,
      })),
    };
  }

  const expired = [];
  for (const key of candidates) {
    const updated = await prisma.apiKey.update({
      where: { id: key.id, organizationId },
      data: { status: "expired" },
    });

    await prisma.auditLog.create({
      data: {
        organizationId,
        action: "API_KEY_EXPIRED_BY_JOB",
        resourceType: "api_key",
        resourceId: key.id,
        detail: `${organization.name} の期限切れAPIキー ${key.name} を expired に更新しました。`,
        beforeData: auditData({
          id: key.id,
          name: key.name,
          keyPrefix: key.keyPrefix,
          status: key.status,
          expiresAt: key.expiresAt,
        }),
        afterData: auditData({
          id: updated.id,
          name: updated.name,
          keyPrefix: updated.keyPrefix,
          status: updated.status,
          expiresAt: updated.expiresAt,
        }),
      },
    });

    expired.push({ id: updated.id, name: updated.name, keyPrefix: updated.keyPrefix });
  }

  return {
    organizationId,
    status: "expired",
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

  const body = (await request.json().catch(() => ({}))) as ExpireApiKeysBody;
  const ids = await organizationIds(body.organizationId);
  const limit = Math.min(Math.max(Math.round(Number(body.limit ?? 100)), 1), 500);
  const dryRun = body.dryRun === true;
  const results = [];

  for (const organizationId of ids) {
    results.push(await expireForOrganization({ organizationId, limit, dryRun }));
  }

  return NextResponse.json({ ok: true, dryRun, results });
}
