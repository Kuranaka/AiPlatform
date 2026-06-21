import { NextResponse } from "next/server";
import crypto from "node:crypto";

import { assertAdmin, getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { createStripeCheckoutSession, stripePriceId } from "@/lib/stripe-billing";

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

  const formData = await request.formData();
  const planId = String(formData.get("billingPlanId") ?? "");
  const plan = await prisma.billingPlan.findUnique({ where: { id: planId } });
  const subscription = await prisma.organizationSubscription.findUnique({
    where: { organizationId: user.organizationId },
  });

  if (!plan || !plan.isActive || !subscription) {
    return NextResponse.redirect(new URL("/?billingError=plan#billing", request.url));
  }

  const priceId = stripePriceId(plan);
  if (!priceId) {
    return NextResponse.redirect(new URL("/?billingError=price#billing", request.url));
  }

  try {
    const origin = appUrl(request);
    const session = await createStripeCheckoutSession({
      priceId,
      quantity: Math.max(subscription.seatLimit, 1),
      customerId: subscription.externalCustomerId,
      organizationId: user.organizationId,
      planCode: plan.code,
      successUrl: `${origin}/?billing=checkout_success#billing`,
      cancelUrl: `${origin}/?billing=checkout_cancel#billing`,
    });

    await prisma.billingEvent.create({
      data: {
        organizationId: user.organizationId,
        provider: "stripe",
        externalEventId: session.id ?? `checkout_${Date.now()}`,
        eventType: "checkout.session.created",
        externalCustomerId: typeof session.customer === "string" ? session.customer : subscription.externalCustomerId,
        status: "processed",
        amount: plan.monthlyPrice,
        payload: {
          sessionId: session.id,
          planCode: plan.code,
          priceId,
        },
        processedAt: new Date(),
      },
    });

    return NextResponse.redirect(session.url!, { status: 303 });
  } catch (error) {
    await prisma.billingEvent.create({
      data: {
        organizationId: user.organizationId,
        provider: "stripe",
        externalEventId: `checkout_failed_${crypto.randomUUID()}`,
        eventType: "checkout.session.create_failed",
        status: "failed",
        amount: plan.monthlyPrice,
        payload: { planCode: plan.code, priceId },
        errorMessage: error instanceof Error ? error.message : "Unknown Stripe Checkout error",
      },
    });
    return NextResponse.redirect(new URL("/?billingError=checkout#billing", request.url));
  }
}
