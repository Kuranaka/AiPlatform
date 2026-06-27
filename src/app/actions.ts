"use server";

import {
  type Prisma,
  RequestStatus,
  RiskLevel,
  RoadmapStatus,
  Role,
  TrainingStatus,
} from "@prisma/client";
import { revalidatePath } from "next/cache";
import { cookies, headers } from "next/headers";
import crypto from "node:crypto";
import { redirect } from "next/navigation";

import {
  normalizeApiKeyScopes,
  normalizeApiKeyStatus,
} from "@/lib/external-api";
import {
  assertAdmin,
  assertCanReview,
  canManageOrganization,
  requireUser,
  SESSION_COOKIE,
  setSessionUser,
} from "@/lib/auth";
import { hashPassword, isPasswordHash, verifyPassword } from "@/lib/password";
import { prisma } from "@/lib/prisma";
import { dispatchNotificationDeliveries as dispatchQueuedNotificationDeliveries } from "@/lib/notification-dispatch";
import { hashReportAccessCode, normalizeReportAccessCode } from "@/lib/report-access";

type EntityKind =
  | "assessment"
  | "workflow"
  | "roadmap"
  | "tool"
  | "policy"
  | "client"
  | "project"
  | "template"
  | "training"
  | "notification_channel"
  | "sso_setting"
  | "api_key"
  | "implementation_package"
  | "implementation_task"
  | "marketplace_asset"
  | "report_snapshot"
  | "request"
  | "log"
  | "creative_review";

function text(formData: FormData, key: string) {
  return String(formData.get(key) ?? "").trim();
}

function numberValue(formData: FormData, key: string, fallback = 0) {
  const value = Number(formData.get(key));
  return Number.isFinite(value) ? value : fallback;
}

function boolValue(formData: FormData, key: string) {
  return formData.get(key) === "on";
}

function optionalDate(formData: FormData, key: string) {
  const value = text(formData, key);
  return value ? new Date(value) : null;
}

function optionalId(formData: FormData, key: string) {
  const value = text(formData, key);
  return value || null;
}

function normalizeSsoProviderType(value: string) {
  const providerType = value.trim().toLowerCase();
  if (providerType !== "oidc" && providerType !== "saml") {
    throw new Error("SSO方式は oidc または saml を指定してください。");
  }
  return providerType;
}

function normalizeDomainName(value: string) {
  const domain = value.trim().toLowerCase();
  if (!/^[a-z0-9][a-z0-9.-]*\.[a-z]{2,}$/.test(domain) || domain.includes("..")) {
    throw new Error("対象ドメインは example.com のような形式で指定してください。");
  }
  return domain;
}

function normalizeSsoReference(value: string) {
  const reference = value.trim();
  if (!reference) return null;
  if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(reference)) {
    throw new Error("secretRef / certificateRef は環境変数名またはシークレット名だけを指定してください。");
  }
  return reference;
}

function normalizeSsoAllowedRoles(value: string) {
  const roles = Array.from(
    new Set(
      (value || "MEMBER")
        .split(",")
        .map((role) => role.trim().toUpperCase())
        .filter(Boolean),
    ),
  );

  if (roles.length === 0) return "MEMBER";
  const invalidRoles = roles.filter((role) => !Object.values(Role).includes(role as Role));
  if (invalidRoles.length > 0) {
    throw new Error(`SSO許可ロールが不正です: ${invalidRoles.join(", ")}`);
  }
  return roles.join(",");
}

const allowedNotificationChannelTypes = new Set(["email", "slack", "chatwork", "teams", "webhook"]);
const allowedNotificationEventTypes = new Set([
  "usage_request_created",
  "usage_request_reviewed",
  "usage_log_high_risk_created",
  "usage_log_human_review_missing",
  "training_completion_pending",
  "creative_review_human_review_recommended",
  "creative_review_status_updated",
  "monthly_report_created",
]);

function normalizeNotificationChannelType(value: string) {
  const channelType = value.trim().toLowerCase();
  if (!allowedNotificationChannelTypes.has(channelType)) {
    throw new Error("外部通知チャネル種別が不正です。");
  }
  return channelType;
}

function normalizeNotificationSecretRef(channelType: string, value: string) {
  const secretRef = normalizeSsoReference(value);
  if (channelType !== "email" && !secretRef) {
    throw new Error("Webhook系の外部通知チャネルにはsecretRefが必要です。");
  }
  return secretRef;
}

function normalizeNotificationTarget(channelType: string, value: string) {
  const target = value.trim();
  if (!target) {
    throw new Error("外部通知チャネルの送信先を指定してください。");
  }
  if (channelType === "email") {
    const recipients = target
      .split(/[,\s;]+/)
      .map((recipient) => recipient.trim())
      .filter(Boolean);
    if (recipients.length === 0 || recipients.some((recipient) => !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(recipient))) {
      throw new Error("メール通知の送信先はメールアドレスで指定してください。");
    }
    return recipients.join(",");
  }
  return target;
}

function normalizeNotificationEventTypes(value: string) {
  const rawValue = value.trim();
  if (!rawValue || rawValue.toLowerCase() === "all") return "all";

  const eventTypes = Array.from(
    new Set(
      rawValue
        .split(",")
        .map((eventType) => eventType.trim())
        .filter(Boolean),
    ),
  );
  const invalidEventTypes = eventTypes.filter((eventType) => !allowedNotificationEventTypes.has(eventType));
  if (invalidEventTypes.length > 0) {
    throw new Error(`対象イベントが不正です: ${invalidEventTypes.join(", ")}`);
  }
  return eventTypes.join(",");
}

const allowedSubscriptionStatuses = new Set([
  "trialing",
  "active",
  "past_due",
  "paused",
  "canceled",
  "unpaid",
  "incomplete",
  "incomplete_expired",
]);
const allowedPaymentMethods = new Set(["stripe", "manual_invoice", "bank_transfer", "other"]);

function normalizeSubscriptionStatus(value: string) {
  const status = value.trim().toLowerCase();
  if (!allowedSubscriptionStatuses.has(status)) {
    throw new Error("契約ステータスが不正です。");
  }
  return status;
}

function normalizePaymentMethod(value: string) {
  const paymentMethod = value.trim().toLowerCase() || "manual_invoice";
  if (!allowedPaymentMethods.has(paymentMethod)) {
    throw new Error("支払方法が不正です。");
  }
  return paymentMethod;
}

function normalizeOptionalEmail(value: string) {
  const email = value.trim();
  if (!email) return null;
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new Error("請求連絡先メールアドレスが不正です。");
  }
  return email;
}

function positiveInt(formData: FormData, key: string, fallback: number) {
  const value = Math.round(numberValue(formData, key, fallback));
  return Math.max(1, value);
}

function nonNegativeInt(formData: FormData, key: string, fallback: number) {
  const value = Math.round(numberValue(formData, key, fallback));
  return Math.max(0, value);
}

function retentionDays(formData: FormData, key: string, fallback: number) {
  const value = Math.round(numberValue(formData, key, fallback));
  if (!Number.isFinite(value) || value < 30 || value > 3650) {
    throw new Error("データ保持期間は30日から3650日の範囲で指定してください。");
  }
  return value;
}

function normalizeExternalBillingId(value: string) {
  const id = value.trim();
  if (!id) return null;
  if (!/^[A-Za-z0-9_:-]{3,128}$/.test(id)) {
    throw new Error("外部決済IDは英数字、_、-、: のみで指定してください。");
  }
  return id;
}

function assertBillingPeriod(start: Date | null, end: Date | null) {
  if (start && end && start > end) {
    throw new Error("契約期間の終了日は開始日以降にしてください。");
  }
}

function normalizeKnownValue(value: string, allowedValues: Set<string>, fallback: string, label: string) {
  const normalized = (value || fallback).trim().toLowerCase();
  if (!allowedValues.has(normalized)) {
    throw new Error(`${label}が不正です。`);
  }
  return normalized;
}

const allowedImplementationPackageStatuses = new Set(["proposed", "active", "completed", "paused"]);
const allowedImplementationTaskStatuses = new Set(["todo", "doing", "done", "blocked"]);
const allowedMarketplaceAssetTypes = new Set([
  "prompt_template",
  "policy_rule",
  "training_course",
  "roadmap_item",
  "checklist",
]);
const allowedMarketplaceStatuses = new Set(["draft", "published", "archived"]);
const allowedMarketplacePriceTiers = new Set(["included", "paid", "enterprise"]);
const allowedMarketplaceSourceTypes = new Set(["prompt_template", "policy_rule", "training_course", "roadmap_item"]);

function normalizeImplementationPackageStatus(value: string) {
  return normalizeKnownValue(value, allowedImplementationPackageStatuses, "proposed", "導入支援パッケージのステータス");
}

function normalizeImplementationTaskStatus(value: string) {
  return normalizeKnownValue(value, allowedImplementationTaskStatuses, "todo", "導入支援タスクのステータス");
}

function assertDateRange(start: Date | null, end: Date | null, label: string) {
  if (start && end && start > end) {
    throw new Error(`${label}の終了日は開始日以降にしてください。`);
  }
}

function normalizeMarketplaceAssetType(value: string) {
  return normalizeKnownValue(value, allowedMarketplaceAssetTypes, "prompt_template", "資産種別");
}

function normalizeMarketplaceStatus(value: string) {
  return normalizeKnownValue(value, allowedMarketplaceStatuses, "draft", "資産の公開状態");
}

function normalizeMarketplacePriceTier(value: string) {
  return normalizeKnownValue(value, allowedMarketplacePriceTiers, "included", "資産の価格区分");
}

function normalizeMarketplaceSourceType(value: string) {
  const sourceType = value.trim().toLowerCase();
  if (!sourceType) return null;
  if (!allowedMarketplaceSourceTypes.has(sourceType)) {
    throw new Error("資産の参照元種別が不正です。");
  }
  return sourceType;
}

function normalizeOptionalReferenceId(value: string) {
  const id = value.trim();
  if (!id) return null;
  if (!/^[A-Za-z0-9_-]{3,128}$/.test(id)) {
    throw new Error("参照元IDが不正です。");
  }
  return id;
}

function normalizeReportHourlyRate(formData: FormData) {
  return nonNegativeInt(formData, "hourlyRate", 3000);
}

function assertReportPeriod(periodStart: Date, periodEnd: Date) {
  if (periodStart > periodEnd) {
    throw new Error("共有レポートの終了日は開始日以降にしてください。");
  }
}

function normalizeReportExpiresAt(formData: FormData) {
  const expiresAt = optionalDate(formData, "expiresAt");
  if (expiresAt) {
    expiresAt.setHours(23, 59, 59, 999);
    if (expiresAt < new Date()) {
      throw new Error("共有レポートの有効期限は今日以降の日付を指定してください。");
    }
  }
  return expiresAt;
}

function normalizeStrongReportAccessCode(value: FormDataEntryValue | string | null | undefined) {
  const accessCode = normalizeReportAccessCode(value);
  if (accessCode && accessCode.length < 8) {
    throw new Error("共有レポートのアクセスコードは8文字以上にしてください。");
  }
  return accessCode;
}

const creativeReviewRules = [
  {
    keyword: "絶対",
    category: "断定表現",
    severity: "high",
    reason: "成果や効果を断定している印象を与える可能性があります。",
    suggestedRevision: "可能性があります、期待できます、など根拠に応じた表現へ調整してください。",
  },
  {
    keyword: "必ず",
    category: "断定表現",
    severity: "high",
    reason: "必ず成果が出るような断定表現として受け取られる可能性があります。",
    suggestedRevision: "条件や個人差があることを踏まえた表現へ変更してください。",
  },
  {
    keyword: "100%",
    category: "断定表現",
    severity: "high",
    reason: "完全性を示す表現は根拠資料の確認が必要になる可能性があります。",
    suggestedRevision: "実績値や調査条件を明記するか、断定を避けた表現へ調整してください。",
  },
  {
    keyword: "誰でも",
    category: "優良誤認リスク",
    severity: "medium",
    reason: "誰にでも同じ効果がある印象を与える可能性があります。",
    suggestedRevision: "対象条件や個人差を踏まえた表現にしてください。",
  },
  {
    keyword: "確実に",
    category: "断定表現",
    severity: "high",
    reason: "結果を保証する表現として見られる可能性があります。",
    suggestedRevision: "確実性を弱め、根拠の範囲内で表現してください。",
  },
  {
    keyword: "No.1",
    category: "根拠資料確認",
    severity: "high",
    reason: "No.1表示には調査条件、対象範囲、時点などの根拠確認が必要です。",
    suggestedRevision: "調査機関、調査期間、対象範囲を併記するか、別表現を検討してください。",
  },
  {
    keyword: "日本一",
    category: "景表法リスク",
    severity: "high",
    reason: "最上級表示は客観的根拠の確認が必要になる可能性があります。",
    suggestedRevision: "根拠資料を確認し、条件を明記してください。",
  },
  {
    keyword: "業界初",
    category: "根拠資料確認",
    severity: "medium",
    reason: "業界初表示は定義や調査範囲の確認が必要です。",
    suggestedRevision: "業界の範囲と確認方法を明確にしてください。",
  },
  {
    keyword: "医師も認めた",
    category: "権威付け表現",
    severity: "high",
    reason: "専門家の推薦・関与を示す表現は根拠と表示条件の確認が必要です。",
    suggestedRevision: "推薦の事実、範囲、個人名/所属の表示可否を確認してください。",
  },
  {
    keyword: "専門家推薦",
    category: "権威付け表現",
    severity: "high",
    reason: "権威付け表現として、推薦の実態や根拠確認が必要になる可能性があります。",
    suggestedRevision: "推薦者、推薦条件、監修範囲を明記できるか確認してください。",
  },
  {
    keyword: "飲むだけで",
    category: "薬機法リスク",
    severity: "high",
    reason: "摂取だけで効果が出る印象を与える可能性があり、薬機法観点の確認を推奨します。",
    suggestedRevision: "生活習慣や個人差を踏まえ、効果を断定しない表現にしてください。",
  },
  {
    keyword: "痩せる",
    category: "薬機法リスク",
    severity: "high",
    reason: "身体変化を直接うたう表現は薬機法・景表法観点の確認が必要です。",
    suggestedRevision: "健康的な生活をサポート、など補助的な表現を検討してください。",
  },
  {
    keyword: "治る",
    category: "薬機法リスク",
    severity: "high",
    reason: "疾病の治癒を示す表現は薬機法上の確認を強く推奨します。",
    suggestedRevision: "医薬品的な効能効果を示さない表現へ変更してください。",
  },
  {
    keyword: "改善する",
    category: "薬機法リスク",
    severity: "medium",
    reason: "身体状態や症状の改善を示す場合、商材によっては確認が必要です。",
    suggestedRevision: "何を、どの範囲で、どの根拠に基づき表現できるか確認してください。",
  },
  {
    keyword: "副作用なし",
    category: "薬機法リスク",
    severity: "high",
    reason: "安全性を断定する表現として見られる可能性があります。",
    suggestedRevision: "安全性について断定せず、注意事項や対象条件を確認してください。",
  },
  {
    keyword: "完全無料",
    category: "有利誤認リスク",
    severity: "medium",
    reason: "費用条件が限定的な場合、有利誤認につながる可能性があります。",
    suggestedRevision: "無料範囲、期間、条件、追加費用の有無を明記してください。",
  },
  {
    keyword: "今だけ必ず",
    category: "有利誤認リスク",
    severity: "medium",
    reason: "限定性と確実性を組み合わせた訴求は条件確認を推奨します。",
    suggestedRevision: "期間、対象、条件を明確にし、断定を避けてください。",
  },
  {
    keyword: "返金保証",
    category: "有利誤認リスク",
    severity: "low",
    reason: "保証条件が明確でない場合、誤認につながる可能性があります。",
    suggestedRevision: "返金条件、対象期間、手続き、除外条件を併記してください。",
  },
  {
    keyword: "最安値",
    category: "景表法リスク",
    severity: "high",
    reason: "価格優位性の最上級表示には比較条件と根拠確認が必要です。",
    suggestedRevision: "比較対象、調査日時、条件を明記するか別表現を検討してください。",
  },
  {
    keyword: "効果を実感",
    category: "薬機法リスク",
    severity: "medium",
    reason: "効果実感を示す表現は商材や表示文脈により確認が必要です。",
    suggestedRevision: "個人の感想である旨や根拠範囲を確認してください。",
  },
] as const;

function detectCreativeFindings(originalText: string) {
  const normalized = originalText.toLowerCase();
  const seen = new Set<string>();

  return creativeReviewRules
    .filter((rule) => normalized.includes(rule.keyword.toLowerCase()))
    .filter((rule) => {
      const key = `${rule.keyword}:${rule.category}`;
      if (seen.has(key)) {
        return false;
      }
      seen.add(key);
      return true;
    })
    .map((rule) => ({
      matchedText: rule.keyword,
      category: rule.category,
      severity: rule.severity,
      reason: rule.reason,
      suggestedRevision: rule.suggestedRevision,
      requiresHumanReview: rule.severity === "high" || rule.severity === "medium",
    }));
}

function overallCreativeRisk(findings: Array<{ severity: string }>) {
  if (findings.some((finding) => finding.severity === "high")) return "high";
  if (findings.some((finding) => finding.severity === "medium")) return "medium";
  return "low";
}

function refresh() {
  revalidatePath("/");
}

async function writeAuditLog({
  organizationId,
  userId,
  action,
  resourceType,
  resourceId,
  detail,
  beforeData,
  afterData,
}: {
  organizationId: string;
  userId?: string | null;
  action: string;
  resourceType: string;
  resourceId?: string | null;
  detail: string;
  beforeData?: Prisma.InputJsonValue | null;
  afterData?: Prisma.InputJsonValue | null;
}) {
  const headerStore = await headers();
  const forwardedFor = headerStore.get("x-forwarded-for");

  await prisma.auditLog.create({
    data: {
      organizationId,
      userId,
      action,
      resourceType,
      resourceId,
      detail,
      beforeData: beforeData ?? undefined,
      afterData: afterData ?? undefined,
      ipAddress: forwardedFor?.split(",")[0]?.trim() || headerStore.get("x-real-ip"),
      userAgent: headerStore.get("user-agent"),
    },
  });
}

function auditData(value: unknown): Prisma.InputJsonValue {
  return JSON.parse(JSON.stringify(value)) as Prisma.InputJsonValue;
}

function apiKeyHash(value: string) {
  return crypto.createHash("sha256").update(value).digest("hex");
}

function newApiKeySecret() {
  return `aip_${crypto.randomBytes(24).toString("base64url")}`;
}

function newShareToken() {
  return crypto.randomBytes(24).toString("base64url");
}

function groupReportTotals<T>(
  items: T[],
  keyFn: (item: T) => string,
  valueFn: (item: T) => number = () => 1,
) {
  return Array.from(
    items.reduce((map, item) => {
      const key = keyFn(item);
      map.set(key, (map.get(key) ?? 0) + valueFn(item));
      return map;
    }, new Map<string, number>()),
  )
    .sort((a, b) => b[1] - a[1])
    .slice(0, 10)
    .map(([label, value]) => ({ label, value }));
}

const reviewerNotificationRoles = [Role.OWNER, Role.ADMIN, Role.MANAGER, Role.REVIEWER];

function notificationEventTypeMatches(eventTypes: string, type: string) {
  return eventTypes === "all" || eventTypes.split(",").map((eventType) => eventType.trim()).includes(type);
}

async function reviewerRecipientIds(organizationId: string, excludeUserId?: string) {
  const recipients = await prisma.user.findMany({
    where: {
      organizationId,
      role: { in: reviewerNotificationRoles },
      ...(excludeUserId ? { id: { not: excludeUserId } } : {}),
    },
    select: { id: true },
  });

  return recipients.map((recipient) => recipient.id);
}

async function trainingRecipientIds(organizationId: string, requiredFor?: Role | null) {
  const recipients = await prisma.user.findMany({
    where: {
      organizationId,
      ...(requiredFor ? { role: requiredFor } : {}),
    },
    select: { id: true },
  });

  return recipients.map((recipient) => recipient.id);
}

async function createNotifications({
  organizationId,
  userIds,
  type,
  title,
  body,
  actionHref,
}: {
  organizationId: string;
  userIds: Array<string | null | undefined>;
  type: string;
  title: string;
  body: string;
  actionHref?: string;
}) {
  const uniqueUserIds = Array.from(new Set(userIds.filter((userId): userId is string => Boolean(userId))));
  if (uniqueUserIds.length === 0) {
    return;
  }

  const channels = await prisma.notificationChannel.findMany({
    where: {
      organizationId,
      enabled: true,
    },
  });
  const matchingChannels = channels.filter((channel) => notificationEventTypeMatches(channel.eventTypes, type));

  for (const userId of uniqueUserIds) {
    const notification = await prisma.notification.create({
      data: {
        organizationId,
        userId,
        type,
        title,
        body,
        actionHref,
      },
    });

    if (matchingChannels.length > 0) {
      await prisma.notificationDelivery.createMany({
        data: matchingChannels.map((channel) => ({
          organizationId,
          notificationId: notification.id,
          notificationChannelId: channel.id,
          channelType: channel.channelType,
          status: "queued",
          payload: {
            notificationId: notification.id,
            userId,
            type,
            title,
            body,
            actionHref,
            target: channel.target,
          },
        })),
      });
    }
  }
}

function requestStatusLabel(status: RequestStatus) {
  const labels: Record<RequestStatus, string> = {
    PENDING: "承認待ち",
    APPROVED: "承認",
    REJECTED: "却下",
  };
  return labels[status] ?? status;
}

function creativeReviewStatusLabel(status: string) {
  const labels: Record<string, string> = {
    draft: "下書き",
    reviewed: "確認済み",
    approved: "承認",
    rejected: "差し戻し",
  };
  return labels[status] ?? status;
}

export async function login(formData: FormData) {
  const email = text(formData, "email");
  const password = text(formData, "password");
  const user = await prisma.user.findUnique({ where: { email } });
  const domain = email.split("@").at(1)?.toLowerCase();

  if (domain) {
    const enforcedSso = await prisma.ssoSetting.findFirst({
      where: { domain, enabled: true, enforced: true, providerType: "oidc" },
      select: { id: true },
    });
    if (enforcedSso) {
      redirect(`/api/auth/oidc/start?settingId=${enforcedSso.id}`);
    }
  }

  const legacyPasswordMatches =
    user && !isPasswordHash(user.passwordHash) && user.passwordHash === password;

  if (!user || (!verifyPassword(password, user.passwordHash) && !legacyPasswordMatches)) {
    if (user) {
      await writeAuditLog({
        organizationId: user.organizationId,
        userId: user.id,
        action: "LOGIN_FAILED",
        resourceType: "session",
        resourceId: user.id,
        detail: `${user.email} のメール/パスワードログインに失敗しました。`,
        afterData: auditData({ email: user.email, reason: "invalid_credentials" }),
      });
    }
    redirect("/login?error=1");
  }

  if (legacyPasswordMatches) {
    await prisma.user.update({
      where: { id: user.id },
      data: { passwordHash: hashPassword(password) },
    });
  }

  await setSessionUser(user.id);

  await writeAuditLog({
    organizationId: user.organizationId,
    userId: user.id,
    action: "LOGIN",
    resourceType: "session",
    resourceId: user.id,
    detail: `${user.name} がログインしました。`,
  });

  redirect("/");
}

export async function logout() {
  const cookieStore = await cookies();
  cookieStore.delete(SESSION_COOKIE);
  redirect("/login");
}

const diagnosisQuestions = [
  {
    id: "aiUsage",
    label: "社員は生成AIを業務利用していますか？",
    options: {
      none: { label: "未使用", adoption: 0, risk: 65, priority: "まずは低リスク業務で生成AIの試行利用を開始する" },
      partial: { label: "一部利用", adoption: 50, risk: 45 },
      company: { label: "全社的に利用", adoption: 100, risk: 30 },
    },
  },
  {
    id: "policy",
    label: "社内AI利用ルールはありますか？",
    options: {
      none: { label: "ない", adoption: 0, risk: 100, priority: "AI利用ルールを明文化する" },
      draft: { label: "暫定あり", adoption: 50, risk: 55 },
      documented: { label: "明文化済み", adoption: 100, risk: 10 },
    },
  },
  {
    id: "clientDataPolicy",
    label: "クライアント情報をAIに入力しないルールはありますか？",
    options: {
      none: { label: "ない", adoption: 0, risk: 100, priority: "クライアント情報・個人情報の入力禁止ルールを明文化する" },
      verbal: { label: "口頭のみ", adoption: 45, risk: 70 },
      documented: { label: "明文化済み", adoption: 100, risk: 10 },
    },
  },
  {
    id: "usageLogs",
    label: "AI利用ログを残していますか？",
    options: {
      none: { label: "ない", adoption: 0, risk: 85, priority: "AI利用ログ運用を開始する" },
      partial: { label: "一部のみ", adoption: 55, risk: 50 },
      company: { label: "全社で記録", adoption: 100, risk: 15 },
    },
  },
  {
    id: "humanReview",
    label: "AI生成物を人間が確認していますか？",
    options: {
      none: { label: "していない", adoption: 0, risk: 100, priority: "AI生成物の人間レビューを必須化する" },
      partial: { label: "一部", adoption: 55, risk: 55 },
      always: { label: "必ず確認", adoption: 100, risk: 10 },
    },
  },
  {
    id: "adRiskReview",
    label: "広告表現リスクを確認していますか？",
    options: {
      none: { label: "していない", adoption: 0, risk: 100, priority: "薬機法・景表法・媒体審査リスクの確認フローを整備する" },
      owner: { label: "担当者判断", adoption: 50, risk: 60 },
      ruled: { label: "ルール化済み", adoption: 100, risk: 15 },
    },
  },
  {
    id: "training",
    label: "社員研修を実施していますか？",
    options: {
      none: { label: "未実施", adoption: 0, risk: 85, priority: "社員向け生成AI安全利用研修を実施する" },
      partial: { label: "一部実施", adoption: 55, risk: 50 },
      all: { label: "全員実施", adoption: 100, risk: 15 },
    },
  },
  {
    id: "templates",
    label: "業務別プロンプトテンプレートはありますか？",
    options: {
      none: { label: "ない", adoption: 0, risk: 55, priority: "業務別プロンプトテンプレートを会社管理にする" },
      personal: { label: "個人ごと", adoption: 55, risk: 45 },
      company: { label: "会社で管理", adoption: 100, risk: 15 },
    },
  },
  {
    id: "clientApproval",
    label: "クライアントごとのAI利用可否を確認していますか？",
    options: {
      none: { label: "していない", adoption: 0, risk: 100, priority: "案件ごとのAI利用可否確認フローを整備する" },
      partial: { label: "一部", adoption: 50, risk: 60 },
      each: { label: "案件ごとに確認", adoption: 100, risk: 10 },
    },
  },
  {
    id: "effectMeasurement",
    label: "AI導入効果を測定していますか？",
    options: {
      none: { label: "していない", adoption: 0, risk: 65, priority: "削減時間と品質スコアを利用ログで測定する" },
      intuition: { label: "感覚値", adoption: 50, risk: 45 },
      logs: { label: "ログで測定", adoption: 100, risk: 15 },
    },
  },
  {
    id: "toolRegistry",
    label: "利用可能なAIツールを台帳管理していますか？",
    options: {
      none: { label: "していない", adoption: 0, risk: 80, priority: "AIツール台帳を作成し、承認済みツールを明確化する" },
      partial: { label: "一部のみ", adoption: 55, risk: 45 },
      managed: { label: "台帳管理済み", adoption: 100, risk: 10 },
    },
  },
  {
    id: "approvalFlow",
    label: "AI利用前の申請・承認フローはありますか？",
    options: {
      none: { label: "ない", adoption: 0, risk: 85, priority: "高リスク案件のAI利用申請・承認フローを整備する" },
      highRisk: { label: "高リスクのみ", adoption: 65, risk: 35 },
      all: { label: "全社で運用", adoption: 100, risk: 10 },
    },
  },
] as const;

function scoreBand(score: number) {
  if (score <= 30) return "導入準備段階";
  if (score <= 60) return "一部活用段階";
  if (score <= 80) return "運用定着段階";
  return "高度活用段階";
}

function riskBand(score: number) {
  if (score <= 30) return "低リスク";
  if (score <= 60) return "中リスク";
  return "高リスク";
}

type DiagnosisAnswer = {
  questionId: string;
  value: string;
};

function toDiagnosisAnswers(value: unknown): DiagnosisAnswer[] {
  if (!Array.isArray(value)) {
    return [];
  }

  return value
    .map((item) => {
      if (!item || typeof item !== "object") {
        return null;
      }
      const candidate = item as Record<string, unknown>;
      const questionId = typeof candidate.questionId === "string" ? candidate.questionId : "";
      const answerValue = typeof candidate.value === "string" ? candidate.value : "";

      return questionId && answerValue ? { questionId, value: answerValue } : null;
    })
    .filter((item): item is DiagnosisAnswer => Boolean(item));
}

function hasAnswer(answers: DiagnosisAnswer[], questionId: string, values: string[]) {
  return answers.some((answer) => answer.questionId === questionId && values.includes(answer.value));
}

function buildRoadmapCandidates(answers: DiagnosisAnswer[], adoptionScore: number) {
  const candidates: Array<{ title: string; phase: string; owner: string; impact: string }> = [];

  if (hasAnswer(answers, "policy", ["none", "draft"])) {
    candidates.push({
      title: "AI利用ルールを明文化する",
      phase: "Phase 1",
      owner: "AI推進室",
      impact: "未公開キャンペーン情報、個人情報、クライアント情報の入力禁止を全社で統一する",
    });
  }
  if (hasAnswer(answers, "training", ["none", "partial"])) {
    candidates.push({
      title: "社員向け生成AI安全利用研修を実施する",
      phase: "Phase 1",
      owner: "AI推進室",
      impact: "薬機法、景表法、著作権、肖像権、媒体審査の基本理解を揃える",
    });
  }
  if (hasAnswer(answers, "usageLogs", ["none", "partial"])) {
    candidates.push({
      title: "AI利用ログ運用を開始する",
      phase: "Phase 2",
      owner: "各部門長",
      impact: "削減時間、品質、人間レビュー有無を月次レポートへ反映できる状態にする",
    });
  }
  if (hasAnswer(answers, "clientApproval", ["none", "partial"])) {
    candidates.push({
      title: "案件ごとのAI利用可否確認フローを整備する",
      phase: "Phase 1",
      owner: "営業/アカウント部門",
      impact: "クライアントごとのAI利用条件を申請前に確認できるようにする",
    });
  }
  if (hasAnswer(answers, "humanReview", ["none", "partial"])) {
    candidates.push({
      title: "AI生成物の人間レビューを必須化する",
      phase: "Phase 1",
      owner: "クリエイティブ局",
      impact: "クライアント提出前の品質、権利、広告表現リスクを低減する",
    });
  }
  if (hasAnswer(answers, "adRiskReview", ["none", "owner"])) {
    candidates.push({
      title: "薬機法・景表法・媒体審査リスクの確認フローを整備する",
      phase: "Phase 1",
      owner: "法務/審査担当",
      impact: "広告表現のNGリスクを担当者判断から標準運用へ移行する",
    });
  }
  if (hasAnswer(answers, "aiUsage", ["none", "partial"]) || adoptionScore <= 60) {
    candidates.push({
      title: "広告文案作成とレポートコメント作成でパイロット運用を開始する",
      phase: "Phase 2",
      owner: "クリエイティブ局",
      impact: "低リスク業務からAI活用の成功事例を作る",
    });
  }
  if (hasAnswer(answers, "effectMeasurement", ["none", "intuition"])) {
    candidates.push({
      title: "月次AI活用レポートを確認する",
      phase: "Phase 3",
      owner: "経営企画",
      impact: "利用件数、削減時間、品質スコアを月次で振り返る",
    });
  }

  return candidates;
}

export async function createAssessment(formData: FormData) {
  const user = await requireUser();
  assertAdmin(user.role);

  const answers = diagnosisQuestions.map((question) => {
    const selected = text(formData, question.id) as keyof typeof question.options;
    const option = question.options[selected] ?? Object.values(question.options)[0];

    return {
      questionId: question.id,
      question: question.label,
      value: selected,
      answer: option.label,
      adoption: option.adoption,
      risk: option.risk,
      priority: "priority" in option ? option.priority : null,
    };
  });
  const adoptionScore = Math.round(
    answers.reduce((sum, answer) => sum + answer.adoption, 0) / answers.length,
  );
  const riskScore = Math.round(
    answers.reduce((sum, answer) => sum + answer.risk, 0) / answers.length,
  );
  const priorities = answers
    .map((answer) => answer.priority ?? "")
    .filter((priority) => priority.length > 0);
  const priorityActions = priorities.length > 0
    ? priorities
    : ["業務別テンプレート整備と効果測定の強化を継続する"];
  const issues = answers
    .filter((answer) => answer.risk >= 70 || answer.adoption <= 30)
    .map((answer) => `${answer.question}: ${answer.answer}`);
  const judgement = scoreBand(adoptionScore);
  const riskLevel = riskBand(riskScore);
  const recommendation =
    adoptionScore <= 30
      ? "まずはAI利用ルールと社員研修から始めることを推奨します。"
      : riskScore >= 61
        ? "クライアント情報・個人情報の入力禁止ルールと利用申請フローの整備を優先してください。"
        : adoptionScore >= 81 && riskScore <= 30
          ? "業務別テンプレート整備と効果測定の強化を推奨します。"
          : "申請、ログ、レビューの運用を標準化し、月次で改善してください。";

  await prisma.assessment.create({
    data: {
      organizationId: user.organizationId,
      category: "AI導入自動診断",
      score: adoptionScore,
      adoptionScore,
      riskScore,
      riskLevel,
      judgement,
      answers,
      issues: issues.length > 0 ? issues.join("\n") : "重大な未整備項目はありません。",
      priorityActions: priorityActions.join("\n"),
      note: `${judgement} / ${riskLevel}`,
      recommendation,
      createdById: user.id,
    },
  });
  refresh();
}

export async function createRoadmapFromAssessment(formData: FormData) {
  const user = await requireUser();
  assertAdmin(user.role);

  const assessment = await prisma.assessment.findUnique({
    where: {
      id: text(formData, "assessmentId"),
      organizationId: user.organizationId,
    },
  });

  if (!assessment) {
    throw new Error("診断結果が見つかりません。");
  }

  const answers = toDiagnosisAnswers(assessment.answers);
  const candidates = buildRoadmapCandidates(
    answers,
    assessment.adoptionScore || assessment.score,
  );
  const existingItems = await prisma.roadmapItem.findMany({
    where: { organizationId: user.organizationId },
    select: { title: true },
  });
  const existingTitles = new Set(existingItems.map((item) => item.title));
  const newItems = candidates.filter((candidate) => !existingTitles.has(candidate.title));

  if (newItems.length > 0) {
    await prisma.roadmapItem.createMany({
      data: newItems.map((item) => ({
        organizationId: user.organizationId,
        title: item.title,
        phase: item.phase,
        owner: item.owner,
        status: RoadmapStatus.PLANNED,
        impact: item.impact,
      })),
    });
  }

  await writeAuditLog({
    organizationId: user.organizationId,
    userId: user.id,
    action: "ROADMAP_GENERATED_FROM_ASSESSMENT",
    resourceType: "assessment",
    resourceId: assessment.id,
    detail: `${assessment.category} からロードマップを ${newItems.length} 件作成しました。`,
  });

  refresh();
}

export async function updateAssessment(formData: FormData) {
  const user = await requireUser();
  assertAdmin(user.role);
  const id = text(formData, "id");

  const existing = await prisma.assessment.findUnique({ where: { id } });
  if (!existing || existing.organizationId !== user.organizationId) {
    throw new Error("対象の診断結果が見つかりません。");
  }

  const assessment = await prisma.assessment.update({
    where: { id, organizationId: user.organizationId },
    data: {
      category: text(formData, "category"),
      score: numberValue(formData, "score"),
      note: text(formData, "note"),
      recommendation: text(formData, "recommendation"),
    },
  });
  await writeAuditLog({
    organizationId: user.organizationId,
    userId: user.id,
    action: "ASSESSMENT_UPDATED",
    resourceType: "assessment",
    resourceId: id,
    detail: `${assessment.category} の診断結果を更新しました。`,
    beforeData: auditData(existing),
    afterData: auditData(assessment),
  });
  refresh();
}

export async function createWorkflow(formData: FormData) {
  const user = await requireUser();
  assertAdmin(user.role);

  await prisma.workflowInventory.create({
    data: {
      organizationId: user.organizationId,
      department: text(formData, "department"),
      taskName: text(formData, "taskName"),
      campaignContext: text(formData, "campaignContext"),
      currentHours: numberValue(formData, "currentHours"),
      monthlyVolume: numberValue(formData, "monthlyVolume"),
      aiOpportunity: text(formData, "aiOpportunity"),
      riskNotes: text(formData, "riskNotes"),
      priority: text(formData, "priority"),
      createdById: user.id,
    },
  });
  refresh();
}

export async function updateWorkflow(formData: FormData) {
  const user = await requireUser();
  assertAdmin(user.role);
  const id = text(formData, "id");

  const existing = await prisma.workflowInventory.findUnique({ where: { id } });
  if (!existing || existing.organizationId !== user.organizationId) {
    throw new Error("対象の業務棚卸しが見つかりません。");
  }

  const workflow = await prisma.workflowInventory.update({
    where: { id, organizationId: user.organizationId },
    data: {
      department: text(formData, "department"),
      taskName: text(formData, "taskName"),
      campaignContext: text(formData, "campaignContext"),
      currentHours: numberValue(formData, "currentHours"),
      monthlyVolume: numberValue(formData, "monthlyVolume"),
      aiOpportunity: text(formData, "aiOpportunity"),
      riskNotes: text(formData, "riskNotes"),
      priority: text(formData, "priority"),
    },
  });
  await writeAuditLog({
    organizationId: user.organizationId,
    userId: user.id,
    action: "WORKFLOW_UPDATED",
    resourceType: "workflow_inventory",
    resourceId: id,
    detail: `${workflow.taskName} の業務棚卸しを更新しました。`,
    beforeData: auditData(existing),
    afterData: auditData(workflow),
  });
  refresh();
}

export async function createRoadmapItem(formData: FormData) {
  const user = await requireUser();
  assertAdmin(user.role);

  await prisma.roadmapItem.create({
    data: {
      organizationId: user.organizationId,
      title: text(formData, "title"),
      phase: text(formData, "phase"),
      owner: text(formData, "owner"),
      dueDate: optionalDate(formData, "dueDate"),
      status: text(formData, "status") as RoadmapStatus,
      impact: text(formData, "impact"),
    },
  });
  refresh();
}

export async function updateRoadmapItem(formData: FormData) {
  const user = await requireUser();
  assertAdmin(user.role);
  const id = text(formData, "id");

  const existing = await prisma.roadmapItem.findUnique({ where: { id } });
  if (!existing || existing.organizationId !== user.organizationId) {
    throw new Error("対象のロードマップ項目が見つかりません。");
  }

  const item = await prisma.roadmapItem.update({
    where: { id, organizationId: user.organizationId },
    data: {
      title: text(formData, "title"),
      phase: text(formData, "phase"),
      owner: text(formData, "owner"),
      dueDate: optionalDate(formData, "dueDate"),
      status: text(formData, "status") as RoadmapStatus,
      impact: text(formData, "impact"),
    },
  });
  await writeAuditLog({
    organizationId: user.organizationId,
    userId: user.id,
    action: "ROADMAP_ITEM_UPDATED",
    resourceType: "roadmap_item",
    resourceId: id,
    detail: `${item.title} のロードマップ項目を更新しました。`,
    beforeData: auditData(existing),
    afterData: auditData(item),
  });
  refresh();
}

export async function createTool(formData: FormData) {
  const user = await requireUser();
  assertAdmin(user.role);

  const tool = await prisma.aiTool.create({
    data: {
      organizationId: user.organizationId,
      name: text(formData, "name"),
      vendor: text(formData, "vendor"),
      category: text(formData, "category"),
      approved: boolValue(formData, "approved"),
      useCases: text(formData, "useCases"),
      riskLevel: text(formData, "riskLevel") as RiskLevel,
      conditions: text(formData, "conditions"),
    },
  });
  await writeAuditLog({
    organizationId: user.organizationId,
    userId: user.id,
    action: "AI_TOOL_CREATED",
    resourceType: "ai_tool",
    resourceId: tool.id,
    detail: `${tool.name} をAIツール台帳に登録しました。`,
  });
  refresh();
}

export async function updateTool(formData: FormData) {
  const user = await requireUser();
  assertAdmin(user.role);
  const id = text(formData, "id");

  const existing = await prisma.aiTool.findUnique({ where: { id } });
  if (!existing || existing.organizationId !== user.organizationId) {
    throw new Error("対象のAIツールが見つかりません。");
  }
  const tool = await prisma.aiTool.update({
    where: { id, organizationId: user.organizationId },
    data: {
      name: text(formData, "name"),
      vendor: text(formData, "vendor"),
      category: text(formData, "category"),
      approved: boolValue(formData, "approved"),
      useCases: text(formData, "useCases"),
      riskLevel: text(formData, "riskLevel") as RiskLevel,
      conditions: text(formData, "conditions"),
    },
  });
  await writeAuditLog({
    organizationId: user.organizationId,
    userId: user.id,
    action: "AI_TOOL_UPDATED",
    resourceType: "ai_tool",
    resourceId: tool.id,
    detail: `${tool.name} のAIツール台帳を更新しました。`,
    beforeData: auditData(existing),
    afterData: auditData(tool),
  });
  refresh();
}

export async function createPolicyRule(formData: FormData) {
  const user = await requireUser();
  assertAdmin(user.role);

  const rule = await prisma.policyRule.create({
    data: {
      organizationId: user.organizationId,
      title: text(formData, "title"),
      category: text(formData, "category"),
      body: text(formData, "body"),
      severity: text(formData, "severity") as RiskLevel,
    },
  });
  await writeAuditLog({
    organizationId: user.organizationId,
    userId: user.id,
    action: "POLICY_RULE_CREATED",
    resourceType: "policy_rule",
    resourceId: rule.id,
    detail: `${rule.title} を社内AI利用ルールに登録しました。`,
  });
  refresh();
}

export async function updatePolicyRule(formData: FormData) {
  const user = await requireUser();
  assertAdmin(user.role);
  const id = text(formData, "id");

  const existing = await prisma.policyRule.findUnique({ where: { id } });
  if (!existing || existing.organizationId !== user.organizationId) {
    throw new Error("対象の社内AI利用ルールが見つかりません。");
  }
  const rule = await prisma.policyRule.update({
    where: { id, organizationId: user.organizationId },
    data: {
      title: text(formData, "title"),
      category: text(formData, "category"),
      body: text(formData, "body"),
      severity: text(formData, "severity") as RiskLevel,
    },
  });
  await writeAuditLog({
    organizationId: user.organizationId,
    userId: user.id,
    action: "POLICY_RULE_UPDATED",
    resourceType: "policy_rule",
    resourceId: rule.id,
    detail: `${rule.title} の社内AI利用ルールを更新しました。`,
    beforeData: auditData(existing),
    afterData: auditData(rule),
  });
  refresh();
}

export async function createClient(formData: FormData) {
  const user = await requireUser();
  assertAdmin(user.role);

  await prisma.client.create({
    data: {
      organizationId: user.organizationId,
      name: text(formData, "name"),
      industry: text(formData, "industry"),
      notes: text(formData, "notes"),
    },
  });
  refresh();
}

export async function updateClient(formData: FormData) {
  const user = await requireUser();
  assertAdmin(user.role);
  const id = text(formData, "id");

  const existing = await prisma.client.findUnique({ where: { id } });
  if (!existing || existing.organizationId !== user.organizationId) {
    throw new Error("対象のクライアントが見つかりません。");
  }
  const client = await prisma.client.update({
    where: { id, organizationId: user.organizationId },
    data: {
      name: text(formData, "name"),
      industry: text(formData, "industry"),
      notes: text(formData, "notes"),
    },
  });
  await writeAuditLog({
    organizationId: user.organizationId,
    userId: user.id,
    action: "CLIENT_UPDATED",
    resourceType: "client",
    resourceId: id,
    detail: `${client.name} のクライアント情報を更新しました。`,
    beforeData: auditData(existing),
    afterData: auditData(client),
  });
  refresh();
}

export async function createProject(formData: FormData) {
  const user = await requireUser();
  assertAdmin(user.role);

  await prisma.project.create({
    data: {
      organizationId: user.organizationId,
      clientId: text(formData, "clientId"),
      name: text(formData, "name"),
      status: text(formData, "status"),
      confidentialInfo: text(formData, "confidentialInfo"),
      notes: text(formData, "notes"),
      startsOn: optionalDate(formData, "startsOn"),
      endsOn: optionalDate(formData, "endsOn"),
    },
  });
  refresh();
}

export async function updateProject(formData: FormData) {
  const user = await requireUser();
  assertAdmin(user.role);
  const id = text(formData, "id");

  const existing = await prisma.project.findUnique({ where: { id } });
  if (!existing || existing.organizationId !== user.organizationId) {
    throw new Error("対象の案件が見つかりません。");
  }
  const project = await prisma.project.update({
    where: { id, organizationId: user.organizationId },
    data: {
      clientId: text(formData, "clientId"),
      name: text(formData, "name"),
      status: text(formData, "status"),
      confidentialInfo: text(formData, "confidentialInfo"),
      notes: text(formData, "notes"),
      startsOn: optionalDate(formData, "startsOn"),
      endsOn: optionalDate(formData, "endsOn"),
    },
  });
  await writeAuditLog({
    organizationId: user.organizationId,
    userId: user.id,
    action: "PROJECT_UPDATED",
    resourceType: "project",
    resourceId: id,
    detail: `${project.name} の案件情報を更新しました。`,
    beforeData: auditData(existing),
    afterData: auditData(project),
  });
  refresh();
}

export async function createTemplate(formData: FormData) {
  const user = await requireUser();
  assertAdmin(user.role);

  await prisma.promptTemplate.create({
    data: {
      organizationId: user.organizationId,
      title: text(formData, "title"),
      workflow: text(formData, "workflow"),
      category: text(formData, "category"),
      body: text(formData, "body"),
      caution: text(formData, "caution"),
      owner: text(formData, "owner"),
    },
  });
  refresh();
}

export async function updateTemplate(formData: FormData) {
  const user = await requireUser();
  assertAdmin(user.role);
  const id = text(formData, "id");

  const existing = await prisma.promptTemplate.findUnique({ where: { id } });
  if (!existing || existing.organizationId !== user.organizationId) {
    throw new Error("対象のプロンプトテンプレートが見つかりません。");
  }
  const template = await prisma.promptTemplate.update({
    where: { id, organizationId: user.organizationId },
    data: {
      title: text(formData, "title"),
      workflow: text(formData, "workflow"),
      category: text(formData, "category"),
      body: text(formData, "body"),
      caution: text(formData, "caution"),
      owner: text(formData, "owner"),
    },
  });
  await writeAuditLog({
    organizationId: user.organizationId,
    userId: user.id,
    action: "PROMPT_TEMPLATE_UPDATED",
    resourceType: "prompt_template",
    resourceId: id,
    detail: `${template.title} のプロンプトテンプレートを更新しました。`,
    beforeData: auditData(existing),
    afterData: auditData(template),
  });
  refresh();
}

export async function createTraining(formData: FormData) {
  const user = await requireUser();
  assertAdmin(user.role);
  const requiredFor = text(formData, "requiredFor");
  const targetRole = requiredFor ? (requiredFor as Role) : null;

  const training = await prisma.trainingCourse.create({
    data: {
      organizationId: user.organizationId,
      title: text(formData, "title"),
      description: text(formData, "description"),
      requiredFor: targetRole,
    },
  });
  await writeAuditLog({
    organizationId: user.organizationId,
    userId: user.id,
    action: "TRAINING_CREATED",
    resourceType: "training_course",
    resourceId: training.id,
    detail: `${training.title} の研修を作成しました。`,
    afterData: auditData(training),
  });
  await createNotifications({
    organizationId: user.organizationId,
    userIds: await trainingRecipientIds(user.organizationId, targetRole),
    type: "training_completion_pending",
    title: "未完了の研修があります",
    body: `${training.title} の受講・完了登録をお願いします。`,
    actionHref: "#training",
  });
  refresh();
}

export async function updateTraining(formData: FormData) {
  const user = await requireUser();
  assertAdmin(user.role);
  const requiredFor = text(formData, "requiredFor");
  const id = text(formData, "id");

  const existing = await prisma.trainingCourse.findUnique({ where: { id } });
  if (!existing || existing.organizationId !== user.organizationId) {
    throw new Error("対象の研修が見つかりません。");
  }
  const training = await prisma.trainingCourse.update({
    where: { id, organizationId: user.organizationId },
    data: {
      title: text(formData, "title"),
      description: text(formData, "description"),
      requiredFor: requiredFor ? (requiredFor as Role) : null,
    },
  });
  await writeAuditLog({
    organizationId: user.organizationId,
    userId: user.id,
    action: "TRAINING_UPDATED",
    resourceType: "training_course",
    resourceId: id,
    detail: `${training.title} の研修を更新しました。`,
    beforeData: auditData(existing),
    afterData: auditData(training),
  });
  refresh();
}

export async function updateTrainingCompletion(formData: FormData) {
  const user = await requireUser();
  const courseId = text(formData, "courseId");
  const targetUserId = canManageOrganization(user.role)
    ? text(formData, "userId") || user.id
    : user.id;
  const status = text(formData, "status") as TrainingStatus;
  const course = await prisma.trainingCourse.findUnique({ where: { id: courseId } });
  if (!course || course.organizationId !== user.organizationId) {
    throw new Error("対象の研修が見つかりません。");
  }
  const existing = await prisma.trainingCompletion.findUnique({
    where: {
      userId_courseId: {
        userId: targetUserId,
        courseId,
      },
    },
  });

  const completion = await prisma.trainingCompletion.upsert({
    where: {
      userId_courseId: {
        userId: targetUserId,
        courseId,
      },
    },
    create: {
      userId: targetUserId,
      courseId,
      status,
      completedAt: status === "COMPLETED" ? new Date() : null,
    },
    update: {
      status,
      completedAt: status === "COMPLETED" ? new Date() : null,
    },
  });
  await writeAuditLog({
    organizationId: user.organizationId,
    userId: user.id,
    action: "TRAINING_COMPLETION_UPDATED",
    resourceType: "training_completion",
    resourceId: completion.id,
    detail: `${course.title} の研修ステータスを ${status} に更新しました。`,
    beforeData: existing ? auditData(existing) : null,
    afterData: auditData(completion),
  });
  refresh();
}

export async function createUsageRequest(formData: FormData) {
  const user = await requireUser();

  const request = await prisma.usageRequest.create({
    data: {
      organizationId: user.organizationId,
      applicantId: user.id,
      toolId: optionalId(formData, "toolId"),
      projectId: optionalId(formData, "projectId"),
      title: text(formData, "title"),
      purpose: text(formData, "purpose"),
      dataCategory: text(formData, "dataCategory"),
      clientCheck: boolValue(formData, "clientCheck"),
      legalCheck: boolValue(formData, "legalCheck"),
      copyrightCheck: boolValue(formData, "copyrightCheck"),
    },
  });
  await writeAuditLog({
    organizationId: user.organizationId,
    userId: user.id,
    action: "USAGE_REQUEST_CREATED",
    resourceType: "usage_request",
    resourceId: request.id,
    detail: `${request.title} のAI利用申請を作成しました。`,
  });
  await createNotifications({
    organizationId: user.organizationId,
    userIds: await reviewerRecipientIds(user.organizationId, user.id),
    type: "usage_request_created",
    title: "AI利用申請が作成されました",
    body: `${user.name} が「${request.title}」を申請しました。`,
    actionHref: "#requests",
  });
  refresh();
}

export async function reviewUsageRequest(formData: FormData) {
  const user = await requireUser();
  assertCanReview(user.role);
  const status = text(formData, "status") as RequestStatus;
  const id = text(formData, "id");
  const existing = await prisma.usageRequest.findUnique({ where: { id } });
  if (!existing || existing.organizationId !== user.organizationId) {
    throw new Error("対象のAI利用申請が見つかりません。");
  }

  const request = await prisma.usageRequest.update({
    where: { id, organizationId: user.organizationId },
    data: {
      status,
      reviewedById: user.id,
      rejectionReason: status === "REJECTED" ? text(formData, "rejectionReason") : null,
    },
  });
  await writeAuditLog({
    organizationId: user.organizationId,
    userId: user.id,
    action:
      status === "APPROVED"
        ? "USAGE_REQUEST_APPROVED"
        : status === "REJECTED"
          ? "USAGE_REQUEST_REJECTED"
          : "USAGE_REQUEST_REVIEW_UPDATED",
    resourceType: "usage_request",
    resourceId: request.id,
    detail: `${request.title} の申請ステータスを ${status} に更新しました。`,
    beforeData: auditData(existing),
    afterData: auditData(request),
  });
  await createNotifications({
    organizationId: user.organizationId,
    userIds: [request.applicantId],
    type: "usage_request_reviewed",
    title: `AI利用申請が${requestStatusLabel(status)}されました`,
    body: `「${request.title}」のステータスが${requestStatusLabel(status)}になりました。`,
    actionHref: "#requests",
  });
  refresh();
}

export async function createUsageLog(formData: FormData) {
  const user = await requireUser();
  const requestId = optionalId(formData, "requestId");
  const request = requestId
    ? await prisma.usageRequest.findUnique({
        where: { id: requestId },
        include: { project: true, tool: true },
      })
    : null;

  if (request) {
    if (request.organizationId !== user.organizationId || request.status !== "APPROVED") {
      throw new Error("承認済みのAI利用申請のみ利用ログに紐づけできます。");
    }
    if (!canManageOrganization(user.role) && request.applicantId !== user.id) {
      throw new Error("自分の承認済み申請のみ利用ログに紐づけできます。");
    }
  }

  const log = await prisma.usageLog.create({
    data: {
      organizationId: user.organizationId,
      userId: user.id,
      requestId,
      toolId: optionalId(formData, "toolId") ?? request?.toolId ?? null,
      projectId: optionalId(formData, "projectId") ?? request?.projectId ?? null,
      templateId: optionalId(formData, "templateId"),
      workType: text(formData, "workType"),
      usagePurpose: text(formData, "usagePurpose") || request?.purpose || "",
      inputDataCategory: text(formData, "inputDataCategory") || request?.dataCategory || "",
      description: text(formData, "description"),
      outputDestination: text(formData, "outputDestination"),
      minutesSaved: numberValue(formData, "minutesSaved"),
      qualityScore: numberValue(formData, "qualityScore", 3),
      humanReviewed: boolValue(formData, "humanReviewed"),
      riskIncident: boolValue(formData, "riskIncident"),
      riskMemo: text(formData, "riskMemo"),
    },
    include: { tool: true },
  });
  await writeAuditLog({
    organizationId: user.organizationId,
    userId: user.id,
    action: "USAGE_LOG_CREATED",
    resourceType: "usage_log",
    resourceId: log.id,
    detail: `${log.workType} のAI利用ログを作成しました。`,
  });
  const reviewerIds = await reviewerRecipientIds(user.organizationId, user.id);
  if (log.riskIncident || log.tool?.riskLevel === RiskLevel.HIGH) {
    await createNotifications({
      organizationId: user.organizationId,
      userIds: reviewerIds,
      type: "usage_log_high_risk_created",
      title: "高リスクのAI利用ログが登録されました",
      body: `${user.name} が ${log.workType} の利用ログを登録しました。リスクメモと入力データ種別を確認してください。`,
      actionHref: "#logs",
    });
  }
  if (!log.humanReviewed) {
    await createNotifications({
      organizationId: user.organizationId,
      userIds: reviewerIds,
      type: "usage_log_human_review_missing",
      title: "人間レビュー未実施のAI利用ログがあります",
      body: `${user.name} が登録した ${log.workType} の利用ログは人間レビュー未実施です。`,
      actionHref: "#logs",
    });
  }
  refresh();
}

export async function updateUsageLog(formData: FormData) {
  const user = await requireUser();
  const id = text(formData, "id");
  const existing = await prisma.usageLog.findUnique({ where: { id } });

  if (!existing || existing.organizationId !== user.organizationId) {
    throw new Error("対象の利用ログが見つかりません。");
  }
  if (!canManageOrganization(user.role) && existing.userId !== user.id) {
    throw new Error("自分の利用ログのみ編集できます。");
  }

  const log = await prisma.usageLog.update({
    where: { id },
    data: {
      requestId: optionalId(formData, "requestId"),
      toolId: optionalId(formData, "toolId"),
      projectId: optionalId(formData, "projectId"),
      templateId: optionalId(formData, "templateId"),
      workType: text(formData, "workType"),
      usagePurpose: text(formData, "usagePurpose"),
      inputDataCategory: text(formData, "inputDataCategory"),
      description: text(formData, "description"),
      outputDestination: text(formData, "outputDestination"),
      minutesSaved: numberValue(formData, "minutesSaved"),
      qualityScore: numberValue(formData, "qualityScore", 3),
      humanReviewed: boolValue(formData, "humanReviewed"),
      riskIncident: boolValue(formData, "riskIncident"),
      riskMemo: text(formData, "riskMemo"),
    },
    include: { tool: true },
  });
  await writeAuditLog({
    organizationId: user.organizationId,
    userId: user.id,
    action: "USAGE_LOG_UPDATED",
    resourceType: "usage_log",
    resourceId: id,
    detail: `${text(formData, "workType")} のAI利用ログを更新しました。`,
    beforeData: auditData(existing),
    afterData: auditData(log),
  });
  const reviewerIds = await reviewerRecipientIds(user.organizationId, user.id);
  if ((log.riskIncident && !existing.riskIncident) || (log.tool?.riskLevel === RiskLevel.HIGH && existing.toolId !== log.toolId)) {
    await createNotifications({
      organizationId: user.organizationId,
      userIds: reviewerIds,
      type: "usage_log_high_risk_created",
      title: "高リスクのAI利用ログが更新されました",
      body: `${user.name} が ${log.workType} の利用ログを高リスクとして更新しました。`,
      actionHref: "#logs",
    });
  }
  if (!log.humanReviewed && existing.humanReviewed) {
    await createNotifications({
      organizationId: user.organizationId,
      userIds: reviewerIds,
      type: "usage_log_human_review_missing",
      title: "人間レビュー未実施のAI利用ログがあります",
      body: `${user.name} が ${log.workType} の利用ログを人間レビュー未実施として更新しました。`,
      actionHref: "#logs",
    });
  }
  refresh();
}

export async function createCreativeReview(formData: FormData) {
  const user = await requireUser();
  const title = text(formData, "title");
  const contentType = text(formData, "contentType");
  const originalText = text(formData, "originalText");
  const clientId = optionalId(formData, "clientId");
  const projectId = optionalId(formData, "projectId");
  const allowedContentTypes = new Set([
    "ad_copy",
    "lp",
    "sns",
    "video_script",
    "banner_text",
    "other",
  ]);

  if (!title || !originalText) {
    throw new Error("タイトルとチェック対象テキストを入力してください。");
  }
  if (!allowedContentTypes.has(contentType)) {
    throw new Error("広告表現チェックの種別が不正です。");
  }

  const [client, project] = await Promise.all([
    clientId ? prisma.client.findUnique({ where: { id: clientId } }) : null,
    projectId ? prisma.project.findUnique({ where: { id: projectId } }) : null,
  ]);

  if (clientId && (!client || client.organizationId !== user.organizationId)) {
    throw new Error("対象のクライアントが見つかりません。");
  }
  if (projectId && (!project || project.organizationId !== user.organizationId)) {
    throw new Error("対象の案件が見つかりません。");
  }
  if (clientId && project && project.clientId !== clientId) {
    throw new Error("クライアントと案件の組み合わせが一致しません。");
  }

  const findings = detectCreativeFindings(originalText);
  const review = await prisma.creativeReview.create({
    data: {
      organizationId: user.organizationId,
      userId: user.id,
      clientId: clientId ?? project?.clientId ?? null,
      projectId,
      title,
      contentType,
      originalText,
      overallRiskLevel: overallCreativeRisk(findings),
      status: "draft",
      humanReviewed: false,
      findings: {
        create: findings.map((finding) => ({
          organizationId: user.organizationId,
          ...finding,
        })),
      },
    },
  });

  await writeAuditLog({
    organizationId: user.organizationId,
    userId: user.id,
    action: "CREATIVE_REVIEW_CREATED",
    resourceType: "creative_review",
    resourceId: review.id,
    detail: `${title} の広告表現チェックを保存しました。`,
  });
  if (findings.some((finding) => finding.requiresHumanReview)) {
    await createNotifications({
      organizationId: user.organizationId,
      userIds: await reviewerRecipientIds(user.organizationId, user.id),
      type: "creative_review_human_review_recommended",
      title: "広告表現チェックの人間レビューが推奨されています",
      body: `「${title}」に${findings.length}件の確認候補があります。法的判断ではなく、専門担当者の確認を推奨します。`,
      actionHref: "#creative-reviews",
    });
  }
  refresh();
}

export async function updateCreativeReviewStatus(formData: FormData) {
  const user = await requireUser();
  assertCanReview(user.role);
  const id = text(formData, "id");
  const status = text(formData, "status");
  const allowedStatuses = new Set(["draft", "reviewed", "approved", "rejected"]);

  if (!allowedStatuses.has(status)) {
    throw new Error("広告表現チェックのステータスが不正です。");
  }

  const existing = await prisma.creativeReview.findUnique({ where: { id } });
  if (!existing || existing.organizationId !== user.organizationId) {
    throw new Error("対象の広告表現チェックが見つかりません。");
  }

  const humanReviewed = boolValue(formData, "humanReviewed");
  const review = await prisma.creativeReview.update({
    where: { id },
    data: {
      status,
      humanReviewed,
      reviewerId: humanReviewed ? user.id : null,
    },
  });

  await writeAuditLog({
    organizationId: user.organizationId,
    userId: user.id,
    action: "CREATIVE_REVIEW_STATUS_UPDATED",
    resourceType: "creative_review",
    resourceId: id,
    detail: `${existing.title} の広告表現チェックを ${status} に更新しました。`,
    beforeData: auditData(existing),
    afterData: auditData(review),
  });
  await createNotifications({
    organizationId: user.organizationId,
    userIds: [existing.userId],
    type: "creative_review_status_updated",
    title: "広告表現チェックがレビューされました",
    body: `「${existing.title}」のステータスが${creativeReviewStatusLabel(status)}になりました。`,
    actionHref: "#creative-reviews",
  });
  refresh();
}

export async function markNotificationRead(formData: FormData) {
  const user = await requireUser();
  const id = text(formData, "id");

  await prisma.notification.updateMany({
    where: {
      id,
      organizationId: user.organizationId,
      userId: user.id,
    },
    data: {
      status: "read",
      readAt: new Date(),
    },
  });
  refresh();
}

export async function dispatchNotificationDeliveries(formData: FormData) {
  const user = await requireUser();
  assertAdmin(user.role);
  const limit = numberValue(formData, "limit", 20);
  const result = await dispatchQueuedNotificationDeliveries({
    organizationId: user.organizationId,
    limit,
  });

  await writeAuditLog({
    organizationId: user.organizationId,
    userId: user.id,
    action: "NOTIFICATION_DELIVERIES_DISPATCHED",
    resourceType: "notification_delivery",
    resourceId: null,
    detail: `外部通知キューを処理しました。sent=${result.sent}, failed=${result.failed}, skipped=${result.skipped}`,
    afterData: auditData(result),
  });
  refresh();
}

export async function createNotificationChannel(formData: FormData) {
  const user = await requireUser();
  assertAdmin(user.role);
  const channelType = normalizeNotificationChannelType(text(formData, "channelType"));

  const channel = await prisma.notificationChannel.create({
    data: {
      organizationId: user.organizationId,
      name: text(formData, "name"),
      channelType,
      enabled: boolValue(formData, "enabled"),
      target: normalizeNotificationTarget(channelType, text(formData, "target")),
      secretRef: normalizeNotificationSecretRef(channelType, text(formData, "secretRef")),
      eventTypes: normalizeNotificationEventTypes(text(formData, "eventTypes")),
      notes: text(formData, "notes"),
    },
  });

  await writeAuditLog({
    organizationId: user.organizationId,
    userId: user.id,
    action: "NOTIFICATION_CHANNEL_CREATED",
    resourceType: "notification_channel",
    resourceId: channel.id,
    detail: `${channel.name} の外部通知チャネルを作成しました。`,
    afterData: auditData(channel),
  });
  refresh();
}

export async function updateNotificationChannel(formData: FormData) {
  const user = await requireUser();
  assertAdmin(user.role);
  const id = text(formData, "id");
  const existing = await prisma.notificationChannel.findUnique({ where: { id } });

  if (!existing || existing.organizationId !== user.organizationId) {
    throw new Error("対象の外部通知チャネルが見つかりません。");
  }

  const channelType = normalizeNotificationChannelType(text(formData, "channelType"));
  const channel = await prisma.notificationChannel.update({
    where: { id },
    data: {
      name: text(formData, "name"),
      channelType,
      enabled: boolValue(formData, "enabled"),
      target: normalizeNotificationTarget(channelType, text(formData, "target")),
      secretRef: normalizeNotificationSecretRef(channelType, text(formData, "secretRef")),
      eventTypes: normalizeNotificationEventTypes(text(formData, "eventTypes")),
      notes: text(formData, "notes"),
    },
  });

  await writeAuditLog({
    organizationId: user.organizationId,
    userId: user.id,
    action: "NOTIFICATION_CHANNEL_UPDATED",
    resourceType: "notification_channel",
    resourceId: channel.id,
    detail: `${channel.name} の外部通知チャネルを更新しました。`,
    beforeData: auditData(existing),
    afterData: auditData(channel),
  });
  refresh();
}

export async function updateOrganizationSettings(formData: FormData) {
  const user = await requireUser();
  assertAdmin(user.role);

  const existing = await prisma.organization.findUnique({ where: { id: user.organizationId } });
  if (!existing) {
    throw new Error("対象の組織が見つかりません。");
  }

  const organization = await prisma.organization.update({
    where: { id: user.organizationId },
    data: {
      dataRetentionDays: retentionDays(formData, "dataRetentionDays", existing.dataRetentionDays),
      securityContactEmail: normalizeOptionalEmail(text(formData, "securityContactEmail")),
      securityNotes: text(formData, "securityNotes") || null,
    },
  });

  await writeAuditLog({
    organizationId: user.organizationId,
    userId: user.id,
    action: "ORGANIZATION_SETTINGS_UPDATED",
    resourceType: "organization",
    resourceId: organization.id,
    detail: `${organization.name} のデータ保持・セキュリティ連絡先設定を更新しました。`,
    beforeData: auditData(existing),
    afterData: auditData(organization),
  });
  refresh();
}

export async function updateOrganizationSubscription(formData: FormData) {
  const user = await requireUser();
  assertAdmin(user.role);

  const id = text(formData, "id");
  const billingPlanId = text(formData, "billingPlanId");
  const existing = await prisma.organizationSubscription.findUnique({
    where: { id },
    include: { billingPlan: true },
  });
  const billingPlan = await prisma.billingPlan.findUnique({ where: { id: billingPlanId } });

  if (!existing || existing.organizationId !== user.organizationId) {
    throw new Error("対象の契約情報が見つかりません。");
  }
  if (!billingPlan || !billingPlan.isActive) {
    throw new Error("対象のプランが見つかりません。");
  }

  const currentSeats = await prisma.user.count({ where: { organizationId: user.organizationId } });
  const currentPeriodStart = optionalDate(formData, "currentPeriodStart");
  const currentPeriodEnd = optionalDate(formData, "currentPeriodEnd");
  assertBillingPeriod(currentPeriodStart, currentPeriodEnd);
  const subscription = await prisma.organizationSubscription.update({
    where: { id },
    data: {
      billingPlanId,
      status: normalizeSubscriptionStatus(text(formData, "status")),
      seatLimit: positiveInt(formData, "seatLimit", billingPlan.seatLimit ?? currentSeats),
      currentSeats,
      trialEndsAt: optionalDate(formData, "trialEndsAt"),
      currentPeriodStart,
      currentPeriodEnd,
      nextBillingAmount: nonNegativeInt(formData, "nextBillingAmount", billingPlan.monthlyPrice),
      paymentMethod: normalizePaymentMethod(text(formData, "paymentMethod")),
      billingContactEmail: normalizeOptionalEmail(text(formData, "billingContactEmail")),
      externalCustomerId: normalizeExternalBillingId(text(formData, "externalCustomerId")),
      externalSubscriptionId: normalizeExternalBillingId(text(formData, "externalSubscriptionId")),
      notes: text(formData, "notes"),
    },
    include: { billingPlan: true },
  });

  await writeAuditLog({
    organizationId: user.organizationId,
    userId: user.id,
    action: "ORGANIZATION_SUBSCRIPTION_UPDATED",
    resourceType: "organization_subscription",
    resourceId: id,
    detail: `${user.organization.name} の契約情報を ${subscription.billingPlan.name} / ${subscription.status} に更新しました。`,
    beforeData: auditData(existing),
    afterData: auditData(subscription),
  });
  refresh();
}

export async function createSsoSetting(formData: FormData) {
  const user = await requireUser();
  assertAdmin(user.role);

  const setting = await prisma.ssoSetting.create({
    data: {
      organizationId: user.organizationId,
      providerType: normalizeSsoProviderType(text(formData, "providerType")),
      name: text(formData, "name"),
      enabled: boolValue(formData, "enabled"),
      enforced: boolValue(formData, "enforced"),
      domain: normalizeDomainName(text(formData, "domain")),
      issuer: text(formData, "issuer") || null,
      ssoUrl: text(formData, "ssoUrl") || null,
      clientId: text(formData, "clientId") || null,
      secretRef: normalizeSsoReference(text(formData, "secretRef")),
      certificateRef: normalizeSsoReference(text(formData, "certificateRef")),
      allowedRoles: normalizeSsoAllowedRoles(text(formData, "allowedRoles")),
      notes: text(formData, "notes"),
    },
  });

  await writeAuditLog({
    organizationId: user.organizationId,
    userId: user.id,
    action: "SSO_SETTING_CREATED",
    resourceType: "sso_setting",
    resourceId: setting.id,
    detail: `${setting.name} のSSO設定を作成しました。`,
    afterData: auditData(setting),
  });
  refresh();
}

export async function updateSsoSetting(formData: FormData) {
  const user = await requireUser();
  assertAdmin(user.role);
  const id = text(formData, "id");
  const existing = await prisma.ssoSetting.findUnique({ where: { id } });

  if (!existing || existing.organizationId !== user.organizationId) {
    throw new Error("対象のSSO設定が見つかりません。");
  }

  const setting = await prisma.ssoSetting.update({
    where: { id },
    data: {
      providerType: normalizeSsoProviderType(text(formData, "providerType")),
      name: text(formData, "name"),
      enabled: boolValue(formData, "enabled"),
      enforced: boolValue(formData, "enforced"),
      domain: normalizeDomainName(text(formData, "domain")),
      issuer: text(formData, "issuer") || null,
      ssoUrl: text(formData, "ssoUrl") || null,
      clientId: text(formData, "clientId") || null,
      secretRef: normalizeSsoReference(text(formData, "secretRef")),
      certificateRef: normalizeSsoReference(text(formData, "certificateRef")),
      allowedRoles: normalizeSsoAllowedRoles(text(formData, "allowedRoles")),
      notes: text(formData, "notes"),
    },
  });

  await writeAuditLog({
    organizationId: user.organizationId,
    userId: user.id,
    action: "SSO_SETTING_UPDATED",
    resourceType: "sso_setting",
    resourceId: setting.id,
    detail: `${setting.name} のSSO設定を更新しました。`,
    beforeData: auditData(existing),
    afterData: auditData(setting),
  });
  refresh();
}

export async function createApiKey(formData: FormData) {
  const user = await requireUser();
  assertAdmin(user.role);

  const providedSecret = text(formData, "secret");
  const secret = providedSecret || newApiKeySecret();

  if (!secret.startsWith("aip_") || secret.length < 24) {
    throw new Error("APIキー本文は aip_ で始まる24文字以上の値にしてください。");
  }

  const key = await prisma.apiKey.create({
    data: {
      organizationId: user.organizationId,
      name: text(formData, "name"),
      keyPrefix: secret.slice(0, 12),
      keyHash: apiKeyHash(secret),
      scopes: normalizeApiKeyScopes(text(formData, "scopes")),
      status: normalizeApiKeyStatus(text(formData, "status")),
      expiresAt: optionalDate(formData, "expiresAt"),
      createdById: user.id,
    },
  });

  await writeAuditLog({
    organizationId: user.organizationId,
    userId: user.id,
    action: "API_KEY_CREATED",
    resourceType: "api_key",
    resourceId: key.id,
    detail: `${key.name} の外部APIキーを作成しました。キー本文は再表示されません。`,
    afterData: auditData({ ...key, keyHash: "[redacted]" }),
  });
  refresh();
}

export async function updateApiKey(formData: FormData) {
  const user = await requireUser();
  assertAdmin(user.role);
  const id = text(formData, "id");
  const existing = await prisma.apiKey.findUnique({ where: { id } });

  if (!existing || existing.organizationId !== user.organizationId) {
    throw new Error("対象のAPIキーが見つかりません。");
  }

  const key = await prisma.apiKey.update({
    where: { id },
    data: {
      name: text(formData, "name"),
      scopes: normalizeApiKeyScopes(text(formData, "scopes")),
      status: normalizeApiKeyStatus(text(formData, "status")),
      expiresAt: optionalDate(formData, "expiresAt"),
    },
  });

  await writeAuditLog({
    organizationId: user.organizationId,
    userId: user.id,
    action: "API_KEY_UPDATED",
    resourceType: "api_key",
    resourceId: key.id,
    detail: `${key.name} の外部APIキー設定を更新しました。`,
    beforeData: auditData({ ...existing, keyHash: "[redacted]" }),
    afterData: auditData({ ...key, keyHash: "[redacted]" }),
  });
  refresh();
}

export async function createImplementationPackage(formData: FormData) {
  const user = await requireUser();
  assertAdmin(user.role);
  const startDate = optionalDate(formData, "startDate");
  const endDate = optionalDate(formData, "endDate");
  assertDateRange(startDate, endDate, "導入支援パッケージ");

  const implementationPackage = await prisma.implementationPackage.create({
    data: {
      organizationId: user.organizationId,
      title: text(formData, "title"),
      status: normalizeImplementationPackageStatus(text(formData, "status")),
      startDate,
      endDate,
      consultantName: text(formData, "consultantName"),
      notes: text(formData, "notes"),
    },
  });

  await writeAuditLog({
    organizationId: user.organizationId,
    userId: user.id,
    action: "IMPLEMENTATION_PACKAGE_CREATED",
    resourceType: "implementation_package",
    resourceId: implementationPackage.id,
    detail: `${implementationPackage.title} の導入支援パッケージを作成しました。`,
    afterData: auditData(implementationPackage),
  });
  refresh();
}

export async function updateImplementationPackage(formData: FormData) {
  const user = await requireUser();
  assertAdmin(user.role);
  const id = text(formData, "id");
  const existing = await prisma.implementationPackage.findUnique({ where: { id } });

  if (!existing || existing.organizationId !== user.organizationId) {
    throw new Error("対象の導入支援パッケージが見つかりません。");
  }

  const startDate = optionalDate(formData, "startDate");
  const endDate = optionalDate(formData, "endDate");
  assertDateRange(startDate, endDate, "導入支援パッケージ");

  const implementationPackage = await prisma.implementationPackage.update({
    where: { id },
    data: {
      title: text(formData, "title"),
      status: normalizeImplementationPackageStatus(text(formData, "status")),
      startDate,
      endDate,
      consultantName: text(formData, "consultantName"),
      notes: text(formData, "notes"),
    },
  });

  await writeAuditLog({
    organizationId: user.organizationId,
    userId: user.id,
    action: "IMPLEMENTATION_PACKAGE_UPDATED",
    resourceType: "implementation_package",
    resourceId: implementationPackage.id,
    detail: `${implementationPackage.title} の導入支援パッケージを更新しました。`,
    beforeData: auditData(existing),
    afterData: auditData(implementationPackage),
  });
  refresh();
}

export async function createImplementationTask(formData: FormData) {
  const user = await requireUser();
  assertAdmin(user.role);
  const implementationPackageId = text(formData, "implementationPackageId");
  const assigneeId = optionalId(formData, "assigneeId");
  const implementationPackage = await prisma.implementationPackage.findUnique({
    where: { id: implementationPackageId },
  });

  if (!implementationPackage || implementationPackage.organizationId !== user.organizationId) {
    throw new Error("対象の導入支援パッケージが見つかりません。");
  }

  if (assigneeId) {
    const assignee = await prisma.user.findUnique({ where: { id: assigneeId } });
    if (!assignee || assignee.organizationId !== user.organizationId) {
      throw new Error("担当者が見つかりません。");
    }
  }

  const task = await prisma.implementationTask.create({
    data: {
      organizationId: user.organizationId,
      implementationPackageId,
      title: text(formData, "title"),
      description: text(formData, "description"),
      assigneeId,
      dueDate: optionalDate(formData, "dueDate"),
      status: normalizeImplementationTaskStatus(text(formData, "status")),
    },
  });

  await writeAuditLog({
    organizationId: user.organizationId,
    userId: user.id,
    action: "IMPLEMENTATION_TASK_CREATED",
    resourceType: "implementation_task",
    resourceId: task.id,
    detail: `${task.title} の導入支援タスクを作成しました。`,
    afterData: auditData(task),
  });
  refresh();
}

export async function updateImplementationTask(formData: FormData) {
  const user = await requireUser();
  assertAdmin(user.role);
  const id = text(formData, "id");
  const assigneeId = optionalId(formData, "assigneeId");
  const existing = await prisma.implementationTask.findUnique({ where: { id } });

  if (!existing || existing.organizationId !== user.organizationId) {
    throw new Error("対象の導入支援タスクが見つかりません。");
  }

  if (assigneeId) {
    const assignee = await prisma.user.findUnique({ where: { id: assigneeId } });
    if (!assignee || assignee.organizationId !== user.organizationId) {
      throw new Error("担当者が見つかりません。");
    }
  }

  const task = await prisma.implementationTask.update({
    where: { id },
    data: {
      title: text(formData, "title"),
      description: text(formData, "description"),
      assigneeId,
      dueDate: optionalDate(formData, "dueDate"),
      status: normalizeImplementationTaskStatus(text(formData, "status")),
    },
  });

  await writeAuditLog({
    organizationId: user.organizationId,
    userId: user.id,
    action: "IMPLEMENTATION_TASK_UPDATED",
    resourceType: "implementation_task",
    resourceId: task.id,
    detail: `${task.title} の導入支援タスクを更新しました。`,
    beforeData: auditData(existing),
    afterData: auditData(task),
  });
  refresh();
}

export async function createMarketplaceAsset(formData: FormData) {
  const user = await requireUser();
  assertAdmin(user.role);

  const asset = await prisma.marketplaceAsset.create({
    data: {
      organizationId: user.organizationId,
      assetType: normalizeMarketplaceAssetType(text(formData, "assetType")),
      title: text(formData, "title"),
      category: text(formData, "category"),
      targetIndustry: text(formData, "targetIndustry") || "広告会社",
      summary: text(formData, "summary"),
      content: text(formData, "content"),
      usageGuide: text(formData, "usageGuide"),
      tags: text(formData, "tags"),
      priceTier: normalizeMarketplacePriceTier(text(formData, "priceTier")),
      status: normalizeMarketplaceStatus(text(formData, "status")),
      sourceType: normalizeMarketplaceSourceType(text(formData, "sourceType")),
      sourceId: normalizeOptionalReferenceId(text(formData, "sourceId")),
      createdById: user.id,
    },
  });

  await writeAuditLog({
    organizationId: user.organizationId,
    userId: user.id,
    action: "MARKETPLACE_ASSET_CREATED",
    resourceType: "marketplace_asset",
    resourceId: asset.id,
    detail: `${asset.title} のマーケットプレイス資産を作成しました。`,
    afterData: auditData(asset),
  });
  refresh();
}

export async function updateMarketplaceAsset(formData: FormData) {
  const user = await requireUser();
  assertAdmin(user.role);
  const id = text(formData, "id");
  const existing = await prisma.marketplaceAsset.findUnique({ where: { id } });

  if (!existing || existing.organizationId !== user.organizationId) {
    throw new Error("対象のマーケットプレイス資産が見つかりません。");
  }

  const asset = await prisma.marketplaceAsset.update({
    where: { id },
    data: {
      assetType: normalizeMarketplaceAssetType(text(formData, "assetType")),
      title: text(formData, "title"),
      category: text(formData, "category"),
      targetIndustry: text(formData, "targetIndustry") || "広告会社",
      summary: text(formData, "summary"),
      content: text(formData, "content"),
      usageGuide: text(formData, "usageGuide"),
      tags: text(formData, "tags"),
      priceTier: normalizeMarketplacePriceTier(text(formData, "priceTier")),
      status: normalizeMarketplaceStatus(text(formData, "status")),
      sourceType: normalizeMarketplaceSourceType(text(formData, "sourceType")),
      sourceId: normalizeOptionalReferenceId(text(formData, "sourceId")),
    },
  });

  await writeAuditLog({
    organizationId: user.organizationId,
    userId: user.id,
    action: "MARKETPLACE_ASSET_UPDATED",
    resourceType: "marketplace_asset",
    resourceId: asset.id,
    detail: `${asset.title} のマーケットプレイス資産を更新しました。`,
    beforeData: auditData(existing),
    afterData: auditData(asset),
  });
  refresh();
}

export async function installMarketplaceAsset(formData: FormData) {
  const user = await requireUser();
  assertAdmin(user.role);
  const id = text(formData, "id");
  const asset = await prisma.marketplaceAsset.findUnique({ where: { id } });

  if (!asset || asset.organizationId !== user.organizationId) {
    throw new Error("対象のマーケットプレイス資産が見つかりません。");
  }

  if (asset.status !== "published") {
    throw new Error("公開済み資産だけを展開できます。");
  }

  let resourceType = asset.assetType;
  let resourceId = asset.id;

  if (asset.assetType === "prompt_template") {
    const template = await prisma.promptTemplate.create({
      data: {
        organizationId: user.organizationId,
        title: asset.title,
        workflow: asset.category,
        category: asset.targetIndustry,
        body: asset.content,
        caution: asset.usageGuide || "クライアント未公開情報や個人情報は入力しないでください。",
        owner: user.name,
      },
    });
    resourceType = "prompt_template";
    resourceId = template.id;
  } else if (asset.assetType === "policy_rule") {
    const rule = await prisma.policyRule.create({
      data: {
        organizationId: user.organizationId,
        title: asset.title,
        category: asset.category,
        body: `${asset.summary}\n\n${asset.content}\n\n${asset.usageGuide}`.trim(),
        severity: RiskLevel.MEDIUM,
      },
    });
    resourceType = "policy_rule";
    resourceId = rule.id;
  } else if (asset.assetType === "training_course") {
    const training = await prisma.trainingCourse.create({
      data: {
        organizationId: user.organizationId,
        title: asset.title,
        description: `${asset.summary}\n\n${asset.content}\n\n${asset.usageGuide}`.trim(),
        requiredFor: Role.MEMBER,
      },
    });
    resourceType = "training_course";
    resourceId = training.id;
  } else if (asset.assetType === "roadmap_item") {
    const roadmapItem = await prisma.roadmapItem.create({
      data: {
        organizationId: user.organizationId,
        title: asset.title,
        phase: asset.category,
        owner: user.name,
        status: RoadmapStatus.PLANNED,
        impact: `${asset.summary}\n\n${asset.usageGuide}`.trim(),
      },
    });
    resourceType = "roadmap_item";
    resourceId = roadmapItem.id;
  } else {
    throw new Error("この資産種別はまだ展開できません。");
  }

  await writeAuditLog({
    organizationId: user.organizationId,
    userId: user.id,
    action: "MARKETPLACE_ASSET_INSTALLED",
    resourceType,
    resourceId,
    detail: `${asset.title} を${resourceType}として展開しました。`,
    afterData: auditData({ assetId: asset.id, assetType: asset.assetType, installedResourceType: resourceType, installedResourceId: resourceId }),
  });
  refresh();
}

export async function createMonthlyReportSnapshot(formData: FormData) {
  const user = await requireUser();
  assertAdmin(user.role);

  const periodStart = optionalDate(formData, "periodStart") ?? new Date();
  periodStart.setHours(0, 0, 0, 0);
  const periodEnd = optionalDate(formData, "periodEnd") ?? new Date(periodStart.getFullYear(), periodStart.getMonth() + 1, 0);
  periodEnd.setHours(23, 59, 59, 999);
  assertReportPeriod(periodStart, periodEnd);
  const hourlyRate = normalizeReportHourlyRate(formData);
  const expiresAt = normalizeReportExpiresAt(formData);
  const accessCode = normalizeStrongReportAccessCode(formData.get("accessCode"));
  const accessCodeHash = hashReportAccessCode(accessCode);

  const [logs, requests, creativeReviews, trainings, users] = await Promise.all([
    prisma.usageLog.findMany({
      where: { organizationId: user.organizationId, createdAt: { gte: periodStart, lte: periodEnd } },
      include: { user: true, tool: true, project: { include: { client: true } }, template: true },
    }),
    prisma.usageRequest.findMany({
      where: { organizationId: user.organizationId, createdAt: { gte: periodStart, lte: periodEnd } },
    }),
    prisma.creativeReview.findMany({
      where: { organizationId: user.organizationId, createdAt: { gte: periodStart, lte: periodEnd } },
      include: { findings: true },
    }),
    prisma.trainingCourse.findMany({
      where: { organizationId: user.organizationId },
      include: { completions: true },
    }),
    prisma.user.findMany({ where: { organizationId: user.organizationId } }),
  ]);

  const minutesSaved = logs.reduce((sum, log) => sum + log.minutesSaved, 0);
  const hoursSaved = Math.round((minutesSaved / 60) * 10) / 10;
  const estimatedCostSaved = hoursSaved * hourlyRate;
  const qualityScore =
    logs.length > 0 ? Math.round((logs.reduce((sum, log) => sum + log.qualityScore, 0) / logs.length) * 10) / 10 : 0;
  const activeUsers = new Set(logs.map((log) => log.userId)).size;
  const highRiskLogs = logs.filter((log) => log.riskIncident || log.tool?.riskLevel === RiskLevel.HIGH).length;
  const unreviewedLogs = logs.filter((log) => !log.humanReviewed).length;
  const approvedRequests = requests.filter((request) => request.status === RequestStatus.APPROVED).length;
  const rejectedRequests = requests.filter((request) => request.status === RequestStatus.REJECTED).length;
  const uncheckedRequests = requests.filter(
    (request) => !request.clientCheck || !request.legalCheck || !request.copyrightCheck,
  ).length;
  const highRiskCreativeReviews = creativeReviews.filter((review) => review.overallRiskLevel === "high").length;
  const creativeHumanReviewRecommended = creativeReviews.filter((review) =>
    review.findings.some((finding) => finding.requiresHumanReview || finding.severity === "high"),
  ).length;
  const unreviewedCreativeReviews = creativeReviews.filter((review) => !review.humanReviewed).length;
  const trainingTargetCount = trainings.reduce(
    (sum, training) =>
      sum + users.filter((targetUser) => !training.requiredFor || training.requiredFor === targetUser.role).length,
    0,
  );
  const completedTrainings = trainings.reduce(
    (sum, training) =>
      sum +
      training.completions.filter(
        (completion) =>
          completion.status === TrainingStatus.COMPLETED &&
          users.some(
            (targetUser) =>
              targetUser.id === completion.userId &&
              (!training.requiredFor || training.requiredFor === targetUser.role),
          ),
      ).length,
    0,
  );
  const trainingRate = trainingTargetCount > 0 ? Math.round((completedTrainings / trainingTargetCount) * 100) : 0;

  const suggestions = [
    unreviewedLogs > 0 ? "人間レビュー未実施ログが多い場合は、AI生成物の人間レビュー運用を徹底してください。" : null,
    highRiskLogs > 0 ? "高リスク利用が多い場合は、入力データ種別とクライアント情報の取り扱いルールを見直してください。" : null,
    trainingRate < 80 ? "研修完了率が低い場合は、必須研修の受講を促してください。" : null,
    uncheckedRequests > 0 ? "申請時のクライアント確認、法務/媒体審査、権利確認チェックを徹底してください。" : null,
    highRiskCreativeReviews > 0
      ? "高リスクの広告表現チェックがあるため、専門担当者レビューと修正履歴の記録を推奨します。"
      : null,
    logs.length < 5 ? "利用ログが少ない場合は、承認済み申請から利用ログを作成する運用を促してください。" : null,
  ].filter((item): item is string => Boolean(item));

  const metrics = {
    usageLogs: logs.length,
    activeUsers,
    requests: requests.length,
    approvedRequests,
    rejectedRequests,
    minutesSaved,
    hoursSaved,
    estimatedCostSaved,
    hourlyRate,
    qualityScore,
    highRiskLogs,
    unreviewedLogs,
    uncheckedRequests,
    creativeReviews: creativeReviews.length,
    highRiskCreativeReviews,
    creativeHumanReviewRecommended,
    unreviewedCreativeReviews,
    trainingRate,
  };
  const breakdowns = {
    workTypes: groupReportTotals(logs, (log) => log.workType, (log) => log.minutesSaved),
    tools: groupReportTotals(logs, (log) => log.tool?.name ?? "ツール未選択"),
    templates: groupReportTotals(logs, (log) => log.template?.title ?? "テンプレート未選択"),
    clients: groupReportTotals(logs, (log) => log.project?.client.name ?? "クライアント未選択"),
  };
  const summary =
    logs.length > 0
      ? `${logs.length}件のAI利用ログから${hoursSaved}時間、約${estimatedCostSaved.toLocaleString("ja-JP")}円の削減を確認しました。平均品質スコアは${qualityScore}/5です。`
      : "対象期間のAI利用ログはまだありません。申請から利用ログを作成し、削減時間とレビュー状況を記録してください。";

  const snapshot = await prisma.reportSnapshot.create({
    data: {
      organizationId: user.organizationId,
      title: text(formData, "title") || `${periodStart.getFullYear()}年${periodStart.getMonth() + 1}月 AI活用レポート`,
      periodStart,
      periodEnd,
      hourlyRate,
      summary,
      metrics: auditData(metrics),
      breakdowns: auditData(breakdowns),
      suggestions: auditData(suggestions),
      shareToken: newShareToken(),
      accessCodeHash,
      status: "published",
      expiresAt,
      createdById: user.id,
    },
  });

  await writeAuditLog({
    organizationId: user.organizationId,
    userId: user.id,
    action: "REPORT_SNAPSHOT_CREATED",
    resourceType: "report_snapshot",
    resourceId: snapshot.id,
    detail: `${snapshot.title} の共有レポートを作成しました。`,
    afterData: auditData({
      id: snapshot.id,
      title: snapshot.title,
      periodStart,
      periodEnd,
      shareToken: snapshot.shareToken,
      accessProtected: Boolean(accessCodeHash),
    }),
  });
  await createNotifications({
    organizationId: user.organizationId,
    userIds: await reviewerRecipientIds(user.organizationId),
    type: "monthly_report_created",
    title: "月次AI活用レポートが作成されました",
    body: `${snapshot.title} の共有レポートを確認できます。`,
    actionHref: `/reports/${snapshot.shareToken}`,
  });
  refresh();
}

export async function updateReportSnapshotStatus(formData: FormData) {
  const user = await requireUser();
  assertAdmin(user.role);

  const id = text(formData, "id");
  const status = text(formData, "status");
  if (status !== "published" && status !== "expired") {
    throw new Error("共有レポートのステータスが不正です。");
  }

  const existing = await prisma.reportSnapshot.findUnique({ where: { id } });
  if (!existing || existing.organizationId !== user.organizationId) {
    throw new Error("対象の共有レポートが見つかりません。");
  }

  const snapshot = await prisma.reportSnapshot.update({
    where: { id, organizationId: user.organizationId },
    data: { status },
  });

  await writeAuditLog({
    organizationId: user.organizationId,
    userId: user.id,
    action: status === "published" ? "REPORT_SNAPSHOT_PUBLISHED" : "REPORT_SNAPSHOT_EXPIRED",
    resourceType: "report_snapshot",
    resourceId: snapshot.id,
    detail:
      status === "published"
        ? `${snapshot.title} の共有レポートを公開状態に戻しました。`
        : `${snapshot.title} の共有レポートを手動で失効しました。`,
    beforeData: auditData({
      id: existing.id,
      title: existing.title,
      shareToken: existing.shareToken,
      status: existing.status,
      expiresAt: existing.expiresAt,
    }),
    afterData: auditData({
      id: snapshot.id,
      title: snapshot.title,
      shareToken: snapshot.shareToken,
      status: snapshot.status,
      expiresAt: snapshot.expiresAt,
    }),
  });
  refresh();
}

export async function deleteEntity(kind: EntityKind, id: string) {
  const user = await requireUser();

  if (kind === "request") {
    const request = await prisma.usageRequest.findUnique({ where: { id } });
    if (!request || request.organizationId !== user.organizationId) {
      throw new Error("対象の申請が見つかりません。");
    }
    if (!canManageOrganization(user.role) && request.applicantId !== user.id) {
      throw new Error("自分の申請のみ削除できます。");
    }
    await prisma.usageRequest.delete({ where: { id } });
    await writeAuditLog({
      organizationId: user.organizationId,
      userId: user.id,
      action: "USAGE_REQUEST_DELETED",
      resourceType: "usage_request",
      resourceId: id,
      detail: `${request.title} のAI利用申請を削除しました。`,
      beforeData: auditData(request),
    });
    refresh();
    return;
  }

  if (kind === "log") {
    const log = await prisma.usageLog.findUnique({ where: { id } });
    if (!log || log.organizationId !== user.organizationId) {
      throw new Error("対象の利用ログが見つかりません。");
    }
    if (!canManageOrganization(user.role) && log.userId !== user.id) {
      throw new Error("自分の利用ログのみ削除できます。");
    }
    await prisma.usageLog.delete({ where: { id } });
    await writeAuditLog({
      organizationId: user.organizationId,
      userId: user.id,
      action: "USAGE_LOG_DELETED",
      resourceType: "usage_log",
      resourceId: id,
      detail: `${log.workType} のAI利用ログを削除しました。`,
      beforeData: auditData(log),
    });
    refresh();
    return;
  }

  if (kind === "creative_review") {
    const review = await prisma.creativeReview.findUnique({ where: { id } });
    if (!review || review.organizationId !== user.organizationId) {
      throw new Error("対象の広告表現チェックが見つかりません。");
    }
    if (!canManageOrganization(user.role) && review.userId !== user.id) {
      throw new Error("自分の広告表現チェックのみ削除できます。");
    }
    await prisma.creativeReview.delete({ where: { id } });
    await writeAuditLog({
      organizationId: user.organizationId,
      userId: user.id,
      action: "CREATIVE_REVIEW_DELETED",
      resourceType: "creative_review",
      resourceId: id,
      detail: `${review.title} の広告表現チェックを削除しました。`,
      beforeData: auditData(review),
    });
    refresh();
    return;
  }

  assertAdmin(user.role);

  switch (kind) {
    case "assessment":
      {
        const assessment = await prisma.assessment.delete({ where: { id, organizationId: user.organizationId } });
        await writeAuditLog({
          organizationId: user.organizationId,
          userId: user.id,
          action: "ASSESSMENT_DELETED",
          resourceType: "assessment",
          resourceId: id,
          detail: `${assessment.category} の診断結果を削除しました。`,
          beforeData: auditData(assessment),
        });
      }
      break;
    case "workflow":
      {
        const workflow = await prisma.workflowInventory.delete({ where: { id, organizationId: user.organizationId } });
        await writeAuditLog({
          organizationId: user.organizationId,
          userId: user.id,
          action: "WORKFLOW_DELETED",
          resourceType: "workflow_inventory",
          resourceId: id,
          detail: `${workflow.taskName} の業務棚卸しを削除しました。`,
          beforeData: auditData(workflow),
        });
      }
      break;
    case "roadmap":
      {
        const item = await prisma.roadmapItem.delete({ where: { id, organizationId: user.organizationId } });
        await writeAuditLog({
          organizationId: user.organizationId,
          userId: user.id,
          action: "ROADMAP_ITEM_DELETED",
          resourceType: "roadmap_item",
          resourceId: id,
          detail: `${item.title} のロードマップ項目を削除しました。`,
          beforeData: auditData(item),
        });
      }
      break;
    case "tool":
      {
        const tool = await prisma.aiTool.delete({ where: { id, organizationId: user.organizationId } });
        await writeAuditLog({
          organizationId: user.organizationId,
          userId: user.id,
          action: "AI_TOOL_DELETED",
          resourceType: "ai_tool",
          resourceId: id,
          detail: `${tool.name} をAIツール台帳から削除しました。`,
          beforeData: auditData(tool),
        });
      }
      break;
    case "policy":
      {
        const rule = await prisma.policyRule.delete({ where: { id, organizationId: user.organizationId } });
        await writeAuditLog({
          organizationId: user.organizationId,
          userId: user.id,
          action: "POLICY_RULE_DELETED",
          resourceType: "policy_rule",
          resourceId: id,
          detail: `${rule.title} を社内AI利用ルールから削除しました。`,
          beforeData: auditData(rule),
        });
      }
      break;
    case "client":
      {
        const client = await prisma.client.delete({ where: { id, organizationId: user.organizationId } });
        await writeAuditLog({
          organizationId: user.organizationId,
          userId: user.id,
          action: "CLIENT_DELETED",
          resourceType: "client",
          resourceId: id,
          detail: `${client.name} のクライアント情報を削除しました。`,
          beforeData: auditData(client),
        });
      }
      break;
    case "project":
      {
        const project = await prisma.project.delete({ where: { id, organizationId: user.organizationId } });
        await writeAuditLog({
          organizationId: user.organizationId,
          userId: user.id,
          action: "PROJECT_DELETED",
          resourceType: "project",
          resourceId: id,
          detail: `${project.name} の案件情報を削除しました。`,
          beforeData: auditData(project),
        });
      }
      break;
    case "template":
      {
        const template = await prisma.promptTemplate.delete({ where: { id, organizationId: user.organizationId } });
        await writeAuditLog({
          organizationId: user.organizationId,
          userId: user.id,
          action: "PROMPT_TEMPLATE_DELETED",
          resourceType: "prompt_template",
          resourceId: id,
          detail: `${template.title} のプロンプトテンプレートを削除しました。`,
          beforeData: auditData(template),
        });
      }
      break;
    case "training":
      {
        const training = await prisma.trainingCourse.delete({ where: { id, organizationId: user.organizationId } });
        await writeAuditLog({
          organizationId: user.organizationId,
          userId: user.id,
          action: "TRAINING_DELETED",
          resourceType: "training_course",
          resourceId: id,
          detail: `${training.title} の研修を削除しました。`,
          beforeData: auditData(training),
        });
      }
      break;
    case "notification_channel":
      {
        const channel = await prisma.notificationChannel.delete({ where: { id, organizationId: user.organizationId } });
        await writeAuditLog({
          organizationId: user.organizationId,
          userId: user.id,
          action: "NOTIFICATION_CHANNEL_DELETED",
          resourceType: "notification_channel",
          resourceId: id,
          detail: `${channel.name} の外部通知チャネルを削除しました。`,
          beforeData: auditData(channel),
        });
      }
      break;
    case "sso_setting":
      {
        const setting = await prisma.ssoSetting.delete({ where: { id, organizationId: user.organizationId } });
        await writeAuditLog({
          organizationId: user.organizationId,
          userId: user.id,
          action: "SSO_SETTING_DELETED",
          resourceType: "sso_setting",
          resourceId: id,
          detail: `${setting.name} のSSO設定を削除しました。`,
          beforeData: auditData(setting),
        });
      }
      break;
    case "api_key":
      {
        const key = await prisma.apiKey.delete({ where: { id, organizationId: user.organizationId } });
        await writeAuditLog({
          organizationId: user.organizationId,
          userId: user.id,
          action: "API_KEY_DELETED",
          resourceType: "api_key",
          resourceId: id,
          detail: `${key.name} の外部APIキーを削除しました。`,
          beforeData: auditData({ ...key, keyHash: "[redacted]" }),
        });
      }
      break;
    case "implementation_package":
      {
        const implementationPackage = await prisma.implementationPackage.delete({
          where: { id, organizationId: user.organizationId },
        });
        await writeAuditLog({
          organizationId: user.organizationId,
          userId: user.id,
          action: "IMPLEMENTATION_PACKAGE_DELETED",
          resourceType: "implementation_package",
          resourceId: id,
          detail: `${implementationPackage.title} の導入支援パッケージを削除しました。`,
          beforeData: auditData(implementationPackage),
        });
      }
      break;
    case "implementation_task":
      {
        const task = await prisma.implementationTask.delete({ where: { id, organizationId: user.organizationId } });
        await writeAuditLog({
          organizationId: user.organizationId,
          userId: user.id,
          action: "IMPLEMENTATION_TASK_DELETED",
          resourceType: "implementation_task",
          resourceId: id,
          detail: `${task.title} の導入支援タスクを削除しました。`,
          beforeData: auditData(task),
        });
      }
      break;
    case "marketplace_asset":
      {
        const asset = await prisma.marketplaceAsset.delete({ where: { id, organizationId: user.organizationId } });
        await writeAuditLog({
          organizationId: user.organizationId,
          userId: user.id,
          action: "MARKETPLACE_ASSET_DELETED",
          resourceType: "marketplace_asset",
          resourceId: id,
          detail: `${asset.title} のマーケットプレイス資産を削除しました。`,
          beforeData: auditData(asset),
        });
      }
      break;
    case "report_snapshot":
      {
        const snapshot = await prisma.reportSnapshot.delete({ where: { id, organizationId: user.organizationId } });
        await writeAuditLog({
          organizationId: user.organizationId,
          userId: user.id,
          action: "REPORT_SNAPSHOT_DELETED",
          resourceType: "report_snapshot",
          resourceId: id,
          detail: `${snapshot.title} の共有レポートを削除しました。`,
          beforeData: auditData({ id: snapshot.id, title: snapshot.title, shareToken: snapshot.shareToken }),
        });
      }
      break;
  }

  refresh();
}
