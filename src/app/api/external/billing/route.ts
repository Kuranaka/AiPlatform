import { NextResponse } from "next/server";

import { requireExternalApiKey } from "@/lib/external-api";
import { prisma } from "@/lib/prisma";

function auditData(value: unknown) {
  return JSON.parse(JSON.stringify(value));
}

function requestIp(request: Request) {
  return request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || request.headers.get("x-real-ip");
}

function serializeSubscription(subscription: {
  id: string;
  status: string;
  seatLimit: number;
  currentSeats: number;
  trialEndsAt: Date | null;
  currentPeriodStart: Date | null;
  currentPeriodEnd: Date | null;
  nextBillingAmount: number;
  paymentMethod: string;
  billingContactEmail: string | null;
  externalCustomerId: string | null;
  externalSubscriptionId: string | null;
  notes: string;
  createdAt: Date;
  updatedAt: Date;
  billingPlan: {
    id: string;
    code: string;
    name: string;
    description: string;
    monthlyPrice: number;
    seatLimit: number | null;
    featureNotes: string;
    isActive: boolean;
  };
} | null) {
  if (!subscription) return null;
  return {
    id: subscription.id,
    status: subscription.status,
    seatLimit: subscription.seatLimit,
    currentSeats: subscription.currentSeats,
    trialEndsAt: subscription.trialEndsAt?.toISOString() ?? null,
    currentPeriodStart: subscription.currentPeriodStart?.toISOString() ?? null,
    currentPeriodEnd: subscription.currentPeriodEnd?.toISOString() ?? null,
    nextBillingAmount: subscription.nextBillingAmount,
    paymentMethod: subscription.paymentMethod,
    billingContactEmail: subscription.billingContactEmail,
    externalCustomerId: subscription.externalCustomerId,
    externalSubscriptionId: subscription.externalSubscriptionId,
    notes: subscription.notes,
    plan: subscription.billingPlan,
    estimatedMrr: subscription.billingPlan.monthlyPrice,
    createdAt: subscription.createdAt.toISOString(),
    updatedAt: subscription.updatedAt.toISOString(),
  };
}

function serializeEvent(event: {
  id: string;
  provider: string;
  externalEventId: string;
  eventType: string;
  externalCustomerId: string | null;
  externalSubscriptionId: string | null;
  status: string;
  amount: number | null;
  currency: string;
  payload: unknown;
  errorMessage: string | null;
  processedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}) {
  return {
    id: event.id,
    provider: event.provider,
    externalEventId: event.externalEventId,
    eventType: event.eventType,
    externalCustomerId: event.externalCustomerId,
    externalSubscriptionId: event.externalSubscriptionId,
    status: event.status,
    amount: event.amount,
    currency: event.currency,
    payload: event.payload,
    errorMessage: event.errorMessage,
    processedAt: event.processedAt?.toISOString() ?? null,
    createdAt: event.createdAt.toISOString(),
    updatedAt: event.updatedAt.toISOString(),
  };
}

export async function GET(request: Request) {
  const auth = await requireExternalApiKey(request, "read:billing");
  if (!auth.ok) {
    return NextResponse.json({ ok: false, message: auth.message }, { status: auth.status });
  }

  const url = new URL(request.url);
  const includeEvents = url.searchParams.get("includeEvents") !== "false";
  const eventLimit = Math.min(Math.max(Number(url.searchParams.get("eventLimit") ?? 50), 1), 100);

  const [subscription, events] = await Promise.all([
    prisma.organizationSubscription.findUnique({
      where: { organizationId: auth.key.organizationId },
      include: { billingPlan: true },
    }),
    includeEvents
      ? prisma.billingEvent.findMany({
          where: { organizationId: auth.key.organizationId },
          orderBy: { createdAt: "desc" },
          take: eventLimit,
        })
      : Promise.resolve([]),
  ]);

  await prisma.auditLog.create({
    data: {
      organizationId: auth.key.organizationId,
      action: "EXTERNAL_BILLING_VIEWED",
      resourceType: "external_api",
      resourceId: auth.key.id,
      detail: `${auth.key.name} で契約/請求APIを参照しました。`,
      afterData: auditData({
        apiKeyId: auth.key.id,
        keyPrefix: auth.key.keyPrefix,
        includeEvents,
        eventLimit,
        eventCount: events.length,
      }),
      ipAddress: requestIp(request),
      userAgent: request.headers.get("user-agent"),
    },
  });

  return NextResponse.json({
    ok: true,
    organization: { id: auth.key.organizationId, name: auth.key.organization.name },
    subscription: serializeSubscription(subscription),
    billingEvents: events.map(serializeEvent),
  });
}
