import crypto from "node:crypto";

import { prisma } from "@/lib/prisma";

const ALLOWED_API_KEY_SCOPES = new Set(["read:reports"]);
const ALLOWED_API_KEY_STATUSES = new Set(["active", "disabled", "expired"]);

function hashApiKey(value: string) {
  return crypto.createHash("sha256").update(value).digest("hex");
}

function scopesOf(value: string) {
  return value
    .split(",")
    .map((scope) => scope.trim())
    .filter(Boolean);
}

export function normalizeApiKeyScopes(value: string) {
  const scopes = Array.from(new Set(scopesOf(value || "read:reports")));
  const invalidScopes = scopes.filter((scope) => !ALLOWED_API_KEY_SCOPES.has(scope));
  if (invalidScopes.length > 0) {
    throw new Error(`Unsupported API key scope: ${invalidScopes.join(", ")}`);
  }
  return scopes.length > 0 ? scopes.join(",") : "read:reports";
}

export function normalizeApiKeyStatus(value: string) {
  const status = (value || "active").trim().toLowerCase();
  if (!ALLOWED_API_KEY_STATUSES.has(status)) {
    throw new Error(`Unsupported API key status: ${status}`);
  }
  return status;
}

export function apiKeyFromRequest(request: Request) {
  const authorization = request.headers.get("authorization") ?? "";
  if (authorization.toLowerCase().startsWith("bearer ")) {
    return authorization.slice("bearer ".length).trim();
  }

  return request.headers.get("x-api-key")?.trim() ?? "";
}

export async function requireExternalApiKey(request: Request, requiredScope: string) {
  const secret = apiKeyFromRequest(request);

  if (!secret || !secret.startsWith("aip_") || secret.length < 24) {
    return { ok: false as const, status: 401, message: "Missing or invalid API key" };
  }

  const key = await prisma.apiKey.findFirst({
    where: {
      keyPrefix: secret.slice(0, 12),
      keyHash: hashApiKey(secret),
    },
    include: { organization: true },
  });

  if (!key || key.status !== "active") {
    return { ok: false as const, status: 401, message: "Missing or invalid API key" };
  }

  if (key.expiresAt && key.expiresAt < new Date()) {
    return { ok: false as const, status: 401, message: "API key expired" };
  }

  const scopes = scopesOf(key.scopes);
  if (!scopes.includes(requiredScope)) {
    return { ok: false as const, status: 403, message: "Insufficient API key scope" };
  }

  await prisma.apiKey.update({
    where: { id: key.id },
    data: { lastUsedAt: new Date() },
  });

  return { ok: true as const, key };
}
