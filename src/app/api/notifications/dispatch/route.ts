import crypto from "node:crypto";

import { NextResponse } from "next/server";

import { assertAdmin, getCurrentUser } from "@/lib/auth";
import { dispatchNotificationDeliveries } from "@/lib/notification-dispatch";
import { prisma } from "@/lib/prisma";

type DispatchBody = {
  organizationId?: string;
  limit?: number;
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

async function organizationIdsForDispatch(requestedOrganizationId?: string) {
  if (requestedOrganizationId) {
    const organization = await prisma.organization.findUnique({
      where: { id: requestedOrganizationId },
      select: { id: true },
    });
    return organization ? [organization.id] : [];
  }

  const queued = await prisma.notificationDelivery.findMany({
    where: { status: { in: ["queued", "failed"] } },
    select: { organizationId: true },
    distinct: ["organizationId"],
    orderBy: { organizationId: "asc" },
  });
  return queued.map((item) => item.organizationId);
}

async function writeDispatchAudit({
  organizationId,
  result,
  request,
  userId = null,
  source,
}: {
  organizationId: string;
  result: Awaited<ReturnType<typeof dispatchNotificationDeliveries>>;
  request: Request;
  userId?: string | null;
  source: "admin_api" | "job";
}) {
  const forwardedFor = request.headers.get("x-forwarded-for");
  await prisma.auditLog.create({
    data: {
      organizationId,
      userId,
      action: "NOTIFICATION_DELIVERIES_DISPATCHED",
      resourceType: "notification_delivery",
      detail: `外部通知キューを${source === "job" ? "ジョブ" : "API"}から処理しました。sent=${result.sent}, failed=${result.failed}, skipped=${result.skipped}`,
      afterData: { ...result, source },
      ipAddress: forwardedFor?.split(",")[0]?.trim() || request.headers.get("x-real-ip"),
      userAgent: request.headers.get("user-agent"),
    },
  });
}

async function dispatchBySecret(request: Request, body: DispatchBody) {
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

  const organizationIds = await organizationIdsForDispatch(body.organizationId);
  const limit = body.limit ?? 20;
  const results = [];

  for (const organizationId of organizationIds) {
    const result = await dispatchNotificationDeliveries({ organizationId, limit });
    await writeDispatchAudit({ organizationId, result, request, source: "job" });
    results.push({ organizationId, result });
  }

  return NextResponse.json({ ok: true, results });
}

export async function POST(request: Request) {
  const body = (await request.json().catch(() => ({}))) as DispatchBody;
  if (secretFromRequest(request)) {
    return dispatchBySecret(request, body);
  }

  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ ok: false, message: "Unauthorized" }, { status: 401 });
  }

  try {
    assertAdmin(user.role);
  } catch {
    return NextResponse.json({ ok: false, message: "Forbidden" }, { status: 403 });
  }

  const result = await dispatchNotificationDeliveries({
    organizationId: user.organizationId,
    limit: body.limit ?? 20,
  });

  await writeDispatchAudit({ organizationId: user.organizationId, result, request, userId: user.id, source: "admin_api" });

  return NextResponse.json({ ok: true, result });
}
