import { NextResponse } from "next/server";
import crypto from "node:crypto";

import { prisma } from "@/lib/prisma";

type BillingWebhookPayload = {
  provider?: string;
  eventId?: string;
  type?: string;
  organizationId?: string;
  customerId?: string;
  subscriptionId?: string;
  planCode?: string;
  status?: string;
  amount?: number;
  currency?: string;
  seatLimit?: number;
  trialEndsAt?: string | number | null;
  currentPeriodStart?: string | number | null;
  currentPeriodEnd?: string | number | null;
};

type StripeEvent = {
  id?: string;
  type?: string;
  data?: { object?: Record<string, unknown> };
};

const BILLING_EVENT_TYPES = new Set([
  "checkout.session.completed",
  "customer.subscription.created",
  "customer.subscription.updated",
  "customer.subscription.deleted",
  "customer.subscription.paused",
  "customer.subscription.trial_will_end",
  "invoice.paid",
  "invoice.payment_failed",
]);

function safeJsonParse<T>(value: string) {
  try {
    return JSON.parse(value) as T;
  } catch {
    return null;
  }
}

function stringValue(value: unknown) {
  return typeof value === "string" ? value : undefined;
}

function numberValue(value: unknown) {
  return typeof value === "number" ? value : undefined;
}

function objectValue(value: unknown) {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function timingSafeStringEqual(left: string, right: string) {
  const leftBuffer = Buffer.from(left);
  const rightBuffer = Buffer.from(right);
  return leftBuffer.length === rightBuffer.length && crypto.timingSafeEqual(leftBuffer, rightBuffer);
}

function metadataValue(object: Record<string, unknown>, key: string) {
  const metadata = object.metadata;
  return metadata && typeof metadata === "object" && !Array.isArray(metadata)
    ? stringValue((metadata as Record<string, unknown>)[key])
    : undefined;
}

function nestedMetadataValue(object: Record<string, unknown>, path: string[], key: string) {
  let current: unknown = object;
  for (const segment of path) {
    if (!current || typeof current !== "object" || Array.isArray(current)) return undefined;
    current = (current as Record<string, unknown>)[segment];
  }
  return current && typeof current === "object" && !Array.isArray(current)
    ? metadataValue(current as Record<string, unknown>, key)
    : undefined;
}

function verifyStripeSignature(rawBody: string, signatureHeader: string, secret: string) {
  const parts = Object.fromEntries(
    signatureHeader
      .split(",")
      .map((part) => part.split("="))
      .filter((part): part is [string, string] => part.length === 2),
  );
  const timestamp = parts.t;
  const signature = parts.v1;
  if (!timestamp || !signature) return false;

  const toleranceSeconds = Number(process.env.STRIPE_WEBHOOK_TOLERANCE_SECONDS ?? "300");
  const ageSeconds = Math.abs(Math.floor(Date.now() / 1000) - Number(timestamp));
  if (!Number.isFinite(ageSeconds) || ageSeconds > toleranceSeconds) return false;

  const expected = crypto
    .createHmac("sha256", secret)
    .update(`${timestamp}.${rawBody}`)
    .digest("hex");

  const expectedBuffer = Buffer.from(expected, "hex");
  const signatureBuffer = Buffer.from(signature, "hex");
  return expectedBuffer.length === signatureBuffer.length && crypto.timingSafeEqual(expectedBuffer, signatureBuffer);
}

function normalizeStripeEvent(event: StripeEvent): BillingWebhookPayload | null {
  const object = objectValue(event.data?.object);
  if (!event.id || !event.type || !object) return null;
  if (!BILLING_EVENT_TYPES.has(event.type)) {
    return {
      provider: "stripe",
      eventId: event.id,
      type: event.type,
    };
  }

  const customerId = stringValue(object.customer);
  const subscriptionId = stringValue(object.subscription) || stringValue(object.id);
  const recurringAmount = numberValue(object.amount_paid) ?? numberValue(object.amount_due) ?? numberValue(object.amount_total);
  const status = stringValue(object.status);
  const organizationId = metadataValue(object, "organizationId") || metadataValue(object, "organization_id");
  const planCode =
    metadataValue(object, "planCode") ||
    metadataValue(object, "plan_code") ||
    nestedMetadataValue(object, ["subscription_details"], "planCode") ||
    nestedMetadataValue(object, ["subscription_details"], "plan_code");

  return {
    provider: "stripe",
    eventId: event.id,
    type: event.type,
    organizationId,
    customerId,
    subscriptionId,
    planCode,
    status,
    amount: recurringAmount,
    currency: stringValue(object.currency)?.toUpperCase(),
    seatLimit: numberValue(object.quantity),
    trialEndsAt: numberValue(object.trial_end) ?? null,
    currentPeriodStart: numberValue(object.current_period_start) ?? null,
    currentPeriodEnd: numberValue(object.current_period_end) ?? null,
  };
}

function storedStripePayload(event: StripeEvent) {
  const object = objectValue(event.data?.object) ?? {};
  return {
    id: event.id,
    type: event.type,
    objectId: stringValue(object.id),
    objectType: stringValue(object.object),
    customerId: stringValue(object.customer),
    subscriptionId: stringValue(object.subscription) || stringValue(object.id),
    status: stringValue(object.status),
    amount: numberValue(object.amount_paid) ?? numberValue(object.amount_due) ?? numberValue(object.amount_total),
    currency: stringValue(object.currency)?.toUpperCase(),
    metadata: object.metadata && typeof object.metadata === "object" && !Array.isArray(object.metadata)
      ? object.metadata
      : undefined,
  };
}

function parseDate(value: string | number | null | undefined) {
  if (value === null || value === undefined || value === "") return null;
  const date = typeof value === "number" ? new Date(value * 1000) : new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

function subscriptionStatus(eventType: string, payloadStatus?: string) {
  if (eventType === "checkout.session.completed" || eventType === "invoice.paid") return "active";
  if (eventType === "invoice.payment_failed") return "past_due";
  if (eventType === "customer.subscription.deleted") return "canceled";
  if (eventType === "customer.subscription.paused") return "paused";
  if (eventType === "customer.subscription.trial_will_end") return "trialing";
  if (payloadStatus) return payloadStatus;
  return "active";
}

async function findOrganizationId(payload: BillingWebhookPayload) {
  if (payload.organizationId) {
    const organization = await prisma.organization.findUnique({ where: { id: payload.organizationId } });
    if (organization) return organization.id;
  }

  if (payload.subscriptionId) {
    const subscription = await prisma.organizationSubscription.findFirst({
      where: { externalSubscriptionId: payload.subscriptionId },
      select: { organizationId: true },
    });
    if (subscription) return subscription.organizationId;
  }

  if (payload.customerId) {
    const subscription = await prisma.organizationSubscription.findFirst({
      where: { externalCustomerId: payload.customerId },
      select: { organizationId: true },
    });
    if (subscription) return subscription.organizationId;
  }

  return null;
}

export async function POST(request: Request) {
  const rawBody = await request.text();
  const stripeSignature = request.headers.get("stripe-signature");
  const stripeWebhookSecret = process.env.STRIPE_WEBHOOK_SECRET;
  const internalWebhookSecret = process.env.BILLING_WEBHOOK_SECRET;
  let payload: BillingWebhookPayload | null = null;
  let storedPayload: unknown = null;

  if (stripeSignature) {
    if (!stripeWebhookSecret) {
      return NextResponse.json({ ok: false, message: "Stripe webhook secret is not configured" }, { status: 503 });
    }
    if (!verifyStripeSignature(rawBody, stripeSignature, stripeWebhookSecret)) {
      return NextResponse.json({ ok: false, message: "Invalid Stripe signature" }, { status: 401 });
    }
    const stripeEvent = safeJsonParse<StripeEvent>(rawBody);
    if (!stripeEvent) {
      return NextResponse.json({ ok: false, message: "Invalid JSON payload" }, { status: 400 });
    }
    payload = normalizeStripeEvent(stripeEvent);
    storedPayload = storedStripePayload(stripeEvent);
  } else {
    if (!internalWebhookSecret) {
      return NextResponse.json({ ok: false, message: "Billing webhook secret is not configured" }, { status: 503 });
    }
    const providedSecret = request.headers.get("x-billing-webhook-secret");
    if (!providedSecret || !timingSafeStringEqual(providedSecret, internalWebhookSecret)) {
      return NextResponse.json({ ok: false, message: "Invalid webhook secret" }, { status: 401 });
    }
    payload = safeJsonParse<BillingWebhookPayload>(rawBody);
    if (!payload) {
      return NextResponse.json({ ok: false, message: "Invalid JSON payload" }, { status: 400 });
    }
    storedPayload = payload;
  }

  if (!payload || !payload.eventId || !payload.type) {
    return NextResponse.json({ ok: false, message: "eventId and type are required" }, { status: 400 });
  }
  if (!BILLING_EVENT_TYPES.has(payload.type)) {
    return NextResponse.json({ ok: true, ignored: true, type: payload.type });
  }

  const provider = payload.provider ?? "stripe";
  const organizationId = await findOrganizationId(payload);
  if (!organizationId) {
    return NextResponse.json({ ok: false, message: "Organization for billing event was not found" }, { status: 404 });
  }

  const duplicate = await prisma.billingEvent.findUnique({
    where: { provider_externalEventId: { provider, externalEventId: payload.eventId } },
  });
  if (duplicate) {
    return NextResponse.json({ ok: true, duplicate: true, eventId: duplicate.id });
  }

  const event = await prisma.billingEvent.create({
    data: {
      organizationId,
      provider,
      externalEventId: payload.eventId,
      eventType: payload.type,
      externalCustomerId: payload.customerId ?? null,
      externalSubscriptionId: payload.subscriptionId ?? null,
      amount: Number.isFinite(payload.amount) ? Math.round(Number(payload.amount)) : null,
      currency: payload.currency ?? "JPY",
      payload: JSON.parse(JSON.stringify(storedPayload ?? payload)),
    },
  });

  try {
    const subscription = await prisma.organizationSubscription.findUnique({ where: { organizationId } });
    if (!subscription) {
      throw new Error("Organization subscription was not found");
    }

    const plan = payload.planCode
      ? await prisma.billingPlan.findUnique({ where: { code: payload.planCode } })
      : null;

    const userCount = await prisma.user.count({ where: { organizationId } });
    const amount = Number.isFinite(payload.amount) ? Math.round(Number(payload.amount)) : subscription.nextBillingAmount;

    await prisma.organizationSubscription.update({
      where: { organizationId },
      data: {
        billingPlanId: plan?.id ?? subscription.billingPlanId,
        status: subscriptionStatus(payload.type, payload.status),
        seatLimit: Number.isFinite(payload.seatLimit)
          ? Math.max(1, Math.round(Number(payload.seatLimit)))
          : plan?.seatLimit ?? subscription.seatLimit,
        currentSeats: userCount,
        trialEndsAt: parseDate(payload.trialEndsAt) ?? subscription.trialEndsAt,
        currentPeriodStart: parseDate(payload.currentPeriodStart) ?? subscription.currentPeriodStart,
        currentPeriodEnd: parseDate(payload.currentPeriodEnd) ?? subscription.currentPeriodEnd,
        nextBillingAmount: amount,
        paymentMethod: provider === "stripe" ? "stripe" : subscription.paymentMethod,
        externalCustomerId: payload.customerId ?? subscription.externalCustomerId,
        externalSubscriptionId: payload.subscriptionId ?? subscription.externalSubscriptionId,
        notes: `${provider} webhook ${payload.type} を反映しました。`,
      },
    });

    await prisma.billingEvent.update({
      where: { id: event.id },
      data: { status: "processed", processedAt: new Date() },
    });

    return NextResponse.json({ ok: true, eventId: event.id, processed: true });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown billing webhook error";
    await prisma.billingEvent.update({
      where: { id: event.id },
      data: { status: "failed", errorMessage: message },
    });

    return NextResponse.json({ ok: false, eventId: event.id, message }, { status: 500 });
  }
}
