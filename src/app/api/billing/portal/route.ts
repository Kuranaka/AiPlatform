import crypto from "node:crypto";

import { NextResponse } from "next/server";

import { assertAdmin, getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { createStripePortalSession } from "@/lib/stripe-billing";

function appUrl(request: Request) {
  return process.env.NEXT_PUBLIC_APP_URL || new URL(request.url).origin;
}

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.redirect(new URL("/login", request.url));
  }
  try {
    assertAdmin(user.role);
  } catch {
    return NextResponse.redirect(new URL("/?billingError=forbidden#billing", request.url));
  }

  const subscription = await prisma.organizationSubscription.findUnique({
    where: { organizationId: user.organizationId },
    include: { billingPlan: true },
  });

  if (!subscription?.externalCustomerId) {
    return NextResponse.redirect(new URL("/?billingError=customer#billing", request.url));
  }

  try {
    const session = await createStripePortalSession({
      customerId: subscription.externalCustomerId,
      returnUrl: `${appUrl(request)}/?billing=portal_return#billing`,
    });

    await prisma.billingEvent.create({
      data: {
        organizationId: user.organizationId,
        provider: "stripe",
        externalEventId: session.id ?? `portal_${Date.now()}`,
        eventType: "billing_portal.session.created",
        externalCustomerId: subscription.externalCustomerId,
        status: "processed",
        amount: subscription.nextBillingAmount,
        payload: { sessionId: session.id },
        processedAt: new Date(),
      },
    });

    return NextResponse.redirect(session.url!, { status: 303 });
  } catch (error) {
    await prisma.billingEvent.create({
      data: {
        organizationId: user.organizationId,
        provider: "stripe",
        externalEventId: `portal_failed_${crypto.randomUUID()}`,
        eventType: "billing_portal.session.create_failed",
        externalCustomerId: subscription.externalCustomerId,
        status: "failed",
        amount: subscription.nextBillingAmount,
        payload: { billingPlanCode: subscription.billingPlan.code },
        errorMessage: error instanceof Error ? error.message : "Unknown Stripe Customer Portal error",
      },
    });
    return NextResponse.redirect(new URL("/?billingError=portal#billing", request.url));
  }
}
