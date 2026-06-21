type StripeSessionResponse = {
  id?: string;
  url?: string;
  customer?: string;
  error?: { message?: string };
};

function stripeSecretKey() {
  const key = process.env.STRIPE_SECRET_KEY;
  if (!key) {
    throw new Error("STRIPE_SECRET_KEY is not configured");
  }
  return key;
}

function priceEnvName(planCode: string) {
  return `STRIPE_PRICE_${planCode.replace(/[^a-zA-Z0-9]/g, "_").toUpperCase()}`;
}

export function stripePriceId(plan: { code: string; externalPriceId?: string | null }) {
  return process.env[priceEnvName(plan.code)] || plan.externalPriceId || null;
}

async function stripePost(path: string, body: URLSearchParams) {
  const response = await fetch(`https://api.stripe.com/v1/${path}`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${stripeSecretKey()}`,
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body,
    cache: "no-store",
  });

  const payload = (await response.json().catch(() => ({}))) as StripeSessionResponse;
  if (!response.ok) {
    throw new Error(payload.error?.message || `Stripe API responded ${response.status}`);
  }
  if (!payload.url) {
    throw new Error("Stripe session URL was not returned");
  }
  return payload;
}

export async function createStripeCheckoutSession({
  priceId,
  quantity,
  customerId,
  organizationId,
  planCode,
  successUrl,
  cancelUrl,
}: {
  priceId: string;
  quantity: number;
  customerId?: string | null;
  organizationId: string;
  planCode: string;
  successUrl: string;
  cancelUrl: string;
}) {
  const body = new URLSearchParams();
  body.set("mode", "subscription");
  body.set("line_items[0][price]", priceId);
  body.set("line_items[0][quantity]", String(Math.max(1, quantity)));
  body.set("client_reference_id", organizationId);
  body.set("success_url", successUrl);
  body.set("cancel_url", cancelUrl);
  body.set("metadata[organizationId]", organizationId);
  body.set("metadata[planCode]", planCode);
  body.set("subscription_data[metadata][organizationId]", organizationId);
  body.set("subscription_data[metadata][planCode]", planCode);
  if (customerId) {
    body.set("customer", customerId);
  }
  return stripePost("checkout/sessions", body);
}

export async function createStripePortalSession({
  customerId,
  returnUrl,
}: {
  customerId: string;
  returnUrl: string;
}) {
  const body = new URLSearchParams();
  body.set("customer", customerId);
  body.set("return_url", returnUrl);
  return stripePost("billing_portal/sessions", body);
}
