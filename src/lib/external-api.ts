import crypto from "node:crypto";

import { prisma } from "@/lib/prisma";

const ALLOWED_API_KEY_SCOPES = new Set([
  "read:reports",
  "read:clients",
  "read:tools",
  "read:policies",
  "read:templates",
  "read:marketplace_assets",
  "read:training",
  "read:requests",
  "read:usage_logs",
  "read:metrics",
  "read:audit_logs",
  "read:billing",
  "read:creative_reviews",
  "write:requests",
  "write:usage_logs",
  "write:creative_reviews",
  "write:training_completions",
  "write:marketplace_installs",
]);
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

function auditData(value: unknown) {
  return JSON.parse(JSON.stringify(value));
}

async function markExpiredApiKey(key: {
  id: string;
  organizationId: string;
  name: string;
  keyPrefix: string;
  status: string;
  expiresAt: Date | null;
}) {
  if (key.status === "expired") return;
  const updated = await prisma.apiKey.update({
    where: { id: key.id },
    data: { status: "expired" },
  });
  await prisma.auditLog.create({
    data: {
      organizationId: key.organizationId,
      action: "API_KEY_EXPIRED_ON_USE",
      resourceType: "api_key",
      resourceId: key.id,
      detail: `期限切れAPIキー ${key.name} の利用を拒否し、ステータスを expired に更新しました。`,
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
    await markExpiredApiKey(key);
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
