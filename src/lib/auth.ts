import crypto from "node:crypto";

import type { Role } from "@prisma/client";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";

import { prisma } from "@/lib/prisma";

export const SESSION_COOKIE = "ai_saas_user";
const SESSION_VERSION = "v1";
const SESSION_MAX_AGE_SECONDS = 60 * 60 * 24 * 7;

function sessionSecret() {
  const secret = process.env.AUTH_SESSION_SECRET || process.env.SESSION_SECRET;
  if (secret) return secret;

  if (process.env.NODE_ENV === "production") {
    throw new Error("AUTH_SESSION_SECRET is required in production.");
  }

  return "development-only-ai-saas-session-secret";
}

function signSessionUserId(userId: string) {
  return crypto.createHmac("sha256", sessionSecret()).update(userId).digest("base64url");
}

export function createSessionCookieValue(userId: string) {
  return `${SESSION_VERSION}.${userId}.${signSessionUserId(userId)}`;
}

function readSessionUserId(value: string | undefined) {
  if (!value) return null;

  const [version, userId, signature] = value.split(".");
  if (version === SESSION_VERSION && userId && signature) {
    const expected = signSessionUserId(userId);
    const expectedBuffer = Buffer.from(expected);
    const signatureBuffer = Buffer.from(signature);
    if (expectedBuffer.length === signatureBuffer.length && crypto.timingSafeEqual(expectedBuffer, signatureBuffer)) {
      return userId;
    }
    return null;
  }

  if (process.env.NODE_ENV !== "production" && /^[0-9a-f-]{20,}$/i.test(value)) {
    return value;
  }

  return null;
}

export async function setSessionUser(userId: string) {
  const cookieStore = await cookies();
  cookieStore.set(SESSION_COOKIE, createSessionCookieValue(userId), {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: SESSION_MAX_AGE_SECONDS,
    secure: process.env.NODE_ENV === "production",
  });
}

export async function getCurrentUser() {
  const cookieStore = await cookies();
  const userId = readSessionUserId(cookieStore.get(SESSION_COOKIE)?.value);

  if (!userId) {
    return null;
  }

  return prisma.user.findUnique({
    where: { id: userId },
    include: { organization: true },
  });
}

export async function requireUser() {
  const user = await getCurrentUser();

  if (!user) {
    redirect("/login");
  }

  return user;
}

export function canManageOrganization(role: string) {
  return role === "OWNER" || role === "ADMIN";
}

export function canReviewSubmissions(role: string) {
  return canManageOrganization(role) || role === "MANAGER" || role === "REVIEWER";
}

export function canViewOrganizationReports(role: string) {
  return canManageOrganization(role) || role === "MANAGER";
}

export function canExportOrganizationData(role: string) {
  return canManageOrganization(role);
}

export function canViewAuditLogs(role: string) {
  return canManageOrganization(role);
}

export function assertAdmin(role: string) {
  if (!canManageOrganization(role)) {
    throw new Error("管理者権限が必要です。");
  }
}

export function assertCanReview(role: string) {
  if (!canReviewSubmissions(role)) {
    throw new Error("レビュー権限が必要です。");
  }
}

export function assertCanExport(role: string) {
  if (!canExportOrganizationData(role)) {
    throw new Error("CSV出力権限が必要です。");
  }
}

export function roleLabel(role: Role | string) {
  const labels: Record<string, string> = {
    OWNER: "owner",
    ADMIN: "admin",
    MANAGER: "manager",
    REVIEWER: "reviewer",
    MEMBER: "member",
    VIEWER: "viewer",
  };

  return labels[role] ?? role;
}
