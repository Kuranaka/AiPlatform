import crypto from "node:crypto";

import { NextResponse } from "next/server";

import { prisma } from "@/lib/prisma";

const OIDC_STATE_COOKIE = "ai_saas_oidc_state";

function callbackUrl(request: Request) {
  const url = new URL(request.url);
  return `${url.origin}/api/auth/oidc/callback`;
}

async function oidcConfiguration(issuer: string) {
  const issuerUrl = issuer.replace(/\/$/, "");
  const response = await fetch(`${issuerUrl}/.well-known/openid-configuration`, { cache: "no-store" });
  if (!response.ok) {
    throw new Error(`OIDC discovery failed: ${response.status}`);
  }
  return (await response.json()) as {
    authorization_endpoint?: string;
    code_challenge_methods_supported?: string[];
  };
}

function codeChallenge(verifier: string) {
  return crypto.createHash("sha256").update(verifier).digest("base64url");
}

export async function GET(request: Request) {
  const url = new URL(request.url);
  const domain = url.searchParams.get("domain")?.trim().toLowerCase();
  const settingId = url.searchParams.get("settingId")?.trim();

  const setting = await prisma.ssoSetting.findFirst({
    where: {
      enabled: true,
      providerType: "oidc",
      ...(settingId ? { id: settingId } : domain ? { domain } : {}),
    },
    orderBy: { createdAt: "asc" },
  });

  if (!setting || !setting.issuer || !setting.clientId) {
    return NextResponse.redirect(new URL("/login?ssoError=not_configured", request.url));
  }

  const clientSecret = setting.secretRef ? process.env[setting.secretRef] : undefined;
  if (setting.secretRef && !clientSecret) {
    return NextResponse.redirect(new URL("/login?ssoError=missing_secret", request.url));
  }

  const discovery = await oidcConfiguration(setting.issuer).catch(() => null);
  const authorizationEndpoint = setting.ssoUrl || discovery?.authorization_endpoint;
  if (!authorizationEndpoint) {
    return NextResponse.redirect(new URL("/login?ssoError=not_configured", request.url));
  }
  if (discovery?.code_challenge_methods_supported && !discovery.code_challenge_methods_supported.includes("S256")) {
    return NextResponse.redirect(new URL("/login?ssoError=pkce", request.url));
  }

  const state = crypto.randomBytes(24).toString("base64url");
  const nonce = crypto.randomBytes(24).toString("base64url");
  const codeVerifier = crypto.randomBytes(32).toString("base64url");
  const redirectUri = callbackUrl(request);
  const authorizeUrl = new URL(authorizationEndpoint);
  authorizeUrl.searchParams.set("client_id", setting.clientId);
  authorizeUrl.searchParams.set("redirect_uri", redirectUri);
  authorizeUrl.searchParams.set("response_type", "code");
  authorizeUrl.searchParams.set("scope", "openid email profile");
  authorizeUrl.searchParams.set("state", state);
  authorizeUrl.searchParams.set("nonce", nonce);
  authorizeUrl.searchParams.set("code_challenge", codeChallenge(codeVerifier));
  authorizeUrl.searchParams.set("code_challenge_method", "S256");

  const response = NextResponse.redirect(authorizeUrl);
  response.cookies.set(
    OIDC_STATE_COOKIE,
    JSON.stringify({ state, nonce, codeVerifier, settingId: setting.id, redirectUri }),
    {
      httpOnly: true,
      maxAge: 60 * 10,
      path: "/",
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production" || url.protocol === "https:",
    },
  );
  return response;
}
