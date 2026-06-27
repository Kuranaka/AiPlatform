import crypto from "node:crypto";

import { Role, type SsoSetting } from "@prisma/client";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";

import { createSessionCookieValue, SESSION_COOKIE } from "@/lib/auth";
import { hashPassword } from "@/lib/password";
import { prisma } from "@/lib/prisma";

const OIDC_STATE_COOKIE = "ai_saas_oidc_state";

type OidcState = {
  state: string;
  nonce: string;
  codeVerifier: string;
  settingId: string;
  redirectUri: string;
};

type OidcTokenResponse = {
  access_token?: string;
  id_token?: string;
  token_type?: string;
};

type OidcClaims = {
  aud?: string | string[];
  email?: string;
  email_verified?: boolean;
  exp?: number;
  iat?: number;
  iss?: string;
  name?: string;
  nbf?: number;
  nonce?: string;
  sub?: string;
};

type OidcJwtHeader = {
  alg?: string;
  kid?: string;
  typ?: string;
};

type OidcJwk = JsonWebKey & {
  alg?: string;
  kid?: string;
};

function parseState(value: string | undefined): OidcState | null {
  if (!value) return null;
  try {
    const parsed = JSON.parse(value) as Partial<OidcState>;
    if (parsed.state && parsed.nonce && parsed.codeVerifier && parsed.settingId && parsed.redirectUri) {
      return parsed as OidcState;
    }
  } catch {
    return null;
  }
  return null;
}

function decodeJwtPart<T>(part: string): T | null {
  try {
    return JSON.parse(Buffer.from(part, "base64url").toString("utf8")) as T;
  } catch {
    return null;
  }
}

async function verifyIdToken(token: string, jwksUri: string, issuer: string, clientId: string) {
  const [encodedHeader, encodedPayload, encodedSignature] = token.split(".");
  if (!encodedHeader || !encodedPayload || !encodedSignature) {
    return null;
  }

  const header = decodeJwtPart<OidcJwtHeader>(encodedHeader);
  const claims = decodeJwtPart<OidcClaims>(encodedPayload);
  if (!header?.alg || !claims) {
    return null;
  }

  const algorithm = {
    RS256: "RSA-SHA256",
    RS384: "RSA-SHA384",
    RS512: "RSA-SHA512",
  }[header.alg];
  if (!algorithm) {
    return null;
  }

  const response = await fetch(jwksUri, { cache: "no-store" });
  if (!response.ok) {
    return null;
  }
  const jwks = (await response.json()) as { keys?: OidcJwk[] };
  const jwk = jwks.keys?.find((key) => (header.kid ? key.kid === header.kid : key.alg === header.alg));
  if (!jwk) {
    return null;
  }

  const publicKey = crypto.createPublicKey({ key: jwk, format: "jwk" });
  const signature = Buffer.from(encodedSignature, "base64url");
  const validSignature = crypto.verify(
    algorithm,
    Buffer.from(`${encodedHeader}.${encodedPayload}`),
    publicKey,
    signature,
  );
  if (!validSignature) {
    return null;
  }

  const now = Math.floor(Date.now() / 1000);
  const clockSkewSeconds = 60;
  const audience = Array.isArray(claims.aud) ? claims.aud : claims.aud ? [claims.aud] : [];
  if (claims.iss !== issuer || !audience.includes(clientId)) {
    return null;
  }
  if (!claims.exp || claims.exp + clockSkewSeconds < now) {
    return null;
  }
  if (claims.nbf && claims.nbf - clockSkewSeconds > now) {
    return null;
  }

  return claims;
}

function firstAllowedRole(value: string) {
  const roles = value
    .split(",")
    .map((role) => role.trim().toUpperCase())
    .filter((role): role is Role => Object.values(Role).includes(role as Role));
  return roles[0] ?? Role.MEMBER;
}

function emailDomain(email: string) {
  return email.split("@").at(1)?.toLowerCase() ?? "";
}

function optionalEmailDomain(email?: string) {
  return email ? emailDomain(email) : null;
}

async function oidcConfiguration(issuer: string) {
  const issuerUrl = issuer.replace(/\/$/, "");
  const response = await fetch(`${issuerUrl}/.well-known/openid-configuration`, { cache: "no-store" });
  if (!response.ok) {
    throw new Error(`OIDC discovery failed: ${response.status}`);
  }
  return (await response.json()) as {
    issuer?: string;
    jwks_uri?: string;
    token_endpoint?: string;
    userinfo_endpoint?: string;
  };
}

async function userInfo(endpoint: string, accessToken: string) {
  const response = await fetch(endpoint, {
    headers: { Authorization: `Bearer ${accessToken}` },
    cache: "no-store",
  });
  if (!response.ok) return {};
  return (await response.json()) as OidcClaims;
}

function requestIp(request: Request) {
  return request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || request.headers.get("x-real-ip");
}

function auditData(value: unknown) {
  return JSON.parse(JSON.stringify(value));
}

async function writeSsoLoginFailure({
  request,
  setting,
  reason,
  emailDomain,
}: {
  request: Request;
  setting: SsoSetting;
  reason: string;
  emailDomain?: string | null;
}) {
  await prisma.auditLog.create({
    data: {
      organizationId: setting.organizationId,
      action: "SSO_LOGIN_FAILED",
      resourceType: "session",
      resourceId: setting.id,
      detail: `${setting.name} のSSOログインに失敗しました。`,
      ipAddress: requestIp(request),
      userAgent: request.headers.get("user-agent"),
      afterData: auditData({
        settingId: setting.id,
        providerType: setting.providerType,
        domain: setting.domain,
        reason,
        emailDomain,
      }),
    },
  });
}

export async function GET(request: Request) {
  const url = new URL(request.url);
  const code = url.searchParams.get("code");
  const returnedState = url.searchParams.get("state");
  const cookieStore = await cookies();
  const state = parseState(cookieStore.get(OIDC_STATE_COOKIE)?.value);

  const failure = (reason: string) => {
    const response = NextResponse.redirect(new URL(`/login?ssoError=${reason}`, request.url));
    response.cookies.delete(OIDC_STATE_COOKIE);
    return response;
  };

  if (!code || !returnedState || !state || returnedState !== state.state) {
    return failure("state");
  }

  const setting = await prisma.ssoSetting.findUnique({ where: { id: state.settingId } });
  if (!setting || !setting.enabled || setting.providerType !== "oidc" || !setting.issuer || !setting.clientId) {
    if (setting) {
      await writeSsoLoginFailure({ request, setting, reason: "not_configured" });
    }
    return failure("not_configured");
  }

  const failureWithAudit = async (reason: string, emailDomain?: string | null) => {
    await writeSsoLoginFailure({ request, setting, reason, emailDomain });
    return failure(reason);
  };

  const discovery = await oidcConfiguration(setting.issuer).catch(() => null);
  if (!discovery?.token_endpoint || !discovery.jwks_uri) {
    return failureWithAudit("not_configured");
  }

  const clientSecret = setting.secretRef ? process.env[setting.secretRef] : undefined;
  if (setting.secretRef && !clientSecret) {
    return failureWithAudit("missing_secret");
  }

  const body = new URLSearchParams({
    grant_type: "authorization_code",
    code,
    redirect_uri: state.redirectUri,
    client_id: setting.clientId,
    code_verifier: state.codeVerifier,
  });
  if (clientSecret) {
    body.set("client_secret", clientSecret);
  }

  const tokenResponse = await fetch(discovery.token_endpoint, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body,
    cache: "no-store",
  });
  if (!tokenResponse.ok) {
    return failureWithAudit("token");
  }

  const token = (await tokenResponse.json()) as OidcTokenResponse;
  if (!token.id_token) {
    return failureWithAudit("id_token");
  }

  const issuer = discovery.issuer ?? setting.issuer.replace(/\/$/, "");
  const idTokenClaims = await verifyIdToken(token.id_token, discovery.jwks_uri, issuer, setting.clientId).catch(
    () => null,
  );
  if (!idTokenClaims) {
    return failureWithAudit("id_token");
  }

  if (idTokenClaims.nonce !== state.nonce) {
    return failureWithAudit("nonce");
  }

  if (!discovery.userinfo_endpoint || !token.access_token) {
    return failureWithAudit("userinfo");
  }

  const profile = await userInfo(discovery.userinfo_endpoint, token.access_token);
  if (profile.email_verified === false || idTokenClaims.email_verified === false) {
    return failureWithAudit("email_unverified", optionalEmailDomain(profile.email || idTokenClaims.email));
  }

  const email = (profile.email || idTokenClaims.email)?.trim().toLowerCase();

  if (!email || emailDomain(email) !== setting.domain.toLowerCase()) {
    return failureWithAudit("domain", optionalEmailDomain(email));
  }

  const name = profile.name?.trim() || email.split("@")[0] || "SSOユーザー";
  const existing = await prisma.user.findUnique({ where: { email } });
  const user =
    existing ??
    (await prisma.user.create({
      data: {
        email,
        name,
        department: "SSO",
        role: firstAllowedRole(setting.allowedRoles),
        organizationId: setting.organizationId,
        passwordHash: hashPassword(crypto.randomUUID()),
      },
    }));

  if (user.organizationId !== setting.organizationId) {
    return failureWithAudit("organization", optionalEmailDomain(email));
  }

  await prisma.auditLog.create({
    data: {
      organizationId: user.organizationId,
      userId: user.id,
      action: "SSO_LOGIN",
      resourceType: "session",
      resourceId: user.id,
      detail: `${user.name} が ${setting.name} でSSOログインしました。`,
      ipAddress: request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || request.headers.get("x-real-ip"),
      userAgent: request.headers.get("user-agent"),
      afterData: { settingId: setting.id, providerType: setting.providerType, domain: setting.domain },
    },
  });

  const response = NextResponse.redirect(new URL("/", request.url));
  response.cookies.delete(OIDC_STATE_COOKIE);
  response.cookies.set(SESSION_COOKIE, createSessionCookieValue(user.id), {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 24 * 7,
    secure: process.env.NODE_ENV === "production" || url.protocol === "https:",
  });
  return response;
}
