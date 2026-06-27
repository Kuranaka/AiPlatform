import crypto from "node:crypto";

import {
  RequestStatus,
  RiskLevel,
  Role,
  TrainingStatus,
} from "@prisma/client";
import { NextResponse } from "next/server";

import { dispatchNotificationDeliveries } from "@/lib/notification-dispatch";
import { prisma } from "@/lib/prisma";

type GenerateBody = {
  organizationId?: string;
  periodStart?: string;
  periodEnd?: string;
  hourlyRate?: number;
  expiresAtDays?: number;
  force?: boolean;
  dispatch?: boolean;
};

function secretFromRequest(request: Request) {
  const authorization = request.headers.get("authorization") ?? "";
  if (authorization.toLowerCase().startsWith("bearer ")) {
    return authorization.slice("bearer ".length).trim();
  }
  return request.headers.get("x-notification-dispatch-secret")?.trim() ?? "";
}

function timingSafeStringEqual(left: string, right: string) {
  const leftBuffer = Buffer.from(left);
  const rightBuffer = Buffer.from(right);
  return leftBuffer.length === rightBuffer.length && crypto.timingSafeEqual(leftBuffer, rightBuffer);
}

function newShareToken() {
  return crypto.randomBytes(24).toString("base64url");
}

function auditData(value: unknown) {
  return JSON.parse(JSON.stringify(value));
}

function startOfDay(value: Date) {
  const date = new Date(value);
  date.setHours(0, 0, 0, 0);
  return date;
}

function endOfDay(value: Date) {
  const date = new Date(value);
  date.setHours(23, 59, 59, 999);
  return date;
}

function defaultPeriod(now = new Date()) {
  const periodStart = new Date(now.getFullYear(), now.getMonth() - 1, 1);
  const periodEnd = new Date(now.getFullYear(), now.getMonth(), 0);
  return { periodStart: startOfDay(periodStart), periodEnd: endOfDay(periodEnd) };
}

function parsePeriod(body: GenerateBody) {
  const fallback = defaultPeriod();
  const periodStart = body.periodStart ? startOfDay(new Date(body.periodStart)) : fallback.periodStart;
  const periodEnd = body.periodEnd ? endOfDay(new Date(body.periodEnd)) : fallback.periodEnd;
  if (Number.isNaN(periodStart.getTime()) || Number.isNaN(periodEnd.getTime()) || periodStart > periodEnd) {
    throw new Error("Invalid report period");
  }
  return { periodStart, periodEnd };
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

function notificationEventTypeMatches(eventTypes: string, type: string) {
  return eventTypes === "all" || eventTypes.split(",").map((eventType) => eventType.trim()).includes(type);
}

async function organizationIds(requestedOrganizationId?: string) {
  if (requestedOrganizationId) {
    const organization = await prisma.organization.findUnique({
      where: { id: requestedOrganizationId },
      select: { id: true },
    });
    return organization ? [organization.id] : [];
  }

  const organizations = await prisma.organization.findMany({
    select: { id: true },
    orderBy: { createdAt: "asc" },
  });
  return organizations.map((organization) => organization.id);
}

async function createReportNotification({
  organizationId,
  title,
  shareToken,
}: {
  organizationId: string;
  title: string;
  shareToken: string;
}) {
  const recipients = await prisma.user.findMany({
    where: {
      organizationId,
      role: { in: [Role.OWNER, Role.ADMIN, Role.MANAGER, Role.REVIEWER] },
    },
    select: { id: true },
  });
  const channels = await prisma.notificationChannel.findMany({
    where: { organizationId, enabled: true },
  });
  const matchingChannels = channels.filter((channel) =>
    notificationEventTypeMatches(channel.eventTypes, "monthly_report_created"),
  );

  for (const recipient of recipients) {
    const notification = await prisma.notification.create({
      data: {
        organizationId,
        userId: recipient.id,
        type: "monthly_report_created",
        title: "月次AI活用レポートが自動作成されました",
        body: `${title} の共有レポートを確認できます。`,
        actionHref: `/reports/${shareToken}`,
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
            userId: recipient.id,
            type: "monthly_report_created",
            title: notification.title,
            body: notification.body,
            actionHref: notification.actionHref,
            target: channel.target,
          },
        })),
      });
    }
  }
}

async function generateForOrganization({
  organizationId,
  periodStart,
  periodEnd,
  hourlyRate,
  expiresAt,
  force,
}: {
  organizationId: string;
  periodStart: Date;
  periodEnd: Date;
  hourlyRate: number;
  expiresAt: Date | null;
  force: boolean;
}) {
  const existing = await prisma.reportSnapshot.findFirst({
    where: {
      organizationId,
      periodStart,
      periodEnd,
      status: "published",
    },
    select: { id: true, shareToken: true, title: true },
  });
  if (existing && !force) {
    return { status: "skipped", snapshot: existing };
  }

  const [logs, requests, creativeReviews, trainings, users, creator] = await Promise.all([
    prisma.usageLog.findMany({
      where: { organizationId, createdAt: { gte: periodStart, lte: periodEnd } },
      include: { user: true, tool: true, project: { include: { client: true } }, template: true },
    }),
    prisma.usageRequest.findMany({
      where: { organizationId, createdAt: { gte: periodStart, lte: periodEnd } },
    }),
    prisma.creativeReview.findMany({
      where: { organizationId, createdAt: { gte: periodStart, lte: periodEnd } },
      include: { findings: true },
    }),
    prisma.trainingCourse.findMany({
      where: { organizationId },
      include: { completions: true },
    }),
    prisma.user.findMany({ where: { organizationId } }),
    prisma.user.findFirst({
      where: { organizationId, role: { in: [Role.OWNER, Role.ADMIN] } },
      orderBy: { createdAt: "asc" },
      select: { id: true },
    }),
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
  const title = `${periodStart.getFullYear()}年${periodStart.getMonth() + 1}月 AI活用レポート`;
  const snapshot = await prisma.reportSnapshot.create({
    data: {
      organizationId,
      title,
      periodStart,
      periodEnd,
      hourlyRate,
      summary,
      metrics: auditData(metrics),
      breakdowns: auditData(breakdowns),
      suggestions: auditData(suggestions),
      shareToken: newShareToken(),
      status: "published",
      expiresAt,
      createdById: creator?.id ?? null,
    },
  });

  await prisma.auditLog.create({
    data: {
      organizationId,
      userId: creator?.id ?? null,
      action: "REPORT_SNAPSHOT_AUTO_CREATED",
      resourceType: "report_snapshot",
      resourceId: snapshot.id,
      detail: `${snapshot.title} をジョブから自動作成しました。`,
      afterData: auditData({
        id: snapshot.id,
        title: snapshot.title,
        periodStart,
        periodEnd,
        shareToken: snapshot.shareToken,
      }),
    },
  });
  await createReportNotification({ organizationId, title: snapshot.title, shareToken: snapshot.shareToken });

  return { status: "created", snapshot: { id: snapshot.id, title: snapshot.title, shareToken: snapshot.shareToken } };
}

export async function POST(request: Request) {
  const expectedSecret = process.env.NOTIFICATION_DISPATCH_SECRET;
  if (!expectedSecret) {
    return NextResponse.json(
      { ok: false, message: "NOTIFICATION_DISPATCH_SECRET is not configured" },
      { status: 503 },
    );
  }

  const providedSecret = secretFromRequest(request);
  if (!providedSecret || !timingSafeStringEqual(providedSecret, expectedSecret)) {
    return NextResponse.json({ ok: false, message: "Invalid dispatch secret" }, { status: 401 });
  }

  const body = (await request.json().catch(() => ({}))) as GenerateBody;
  let periodStart: Date;
  let periodEnd: Date;
  try {
    ({ periodStart, periodEnd } = parsePeriod(body));
  } catch (error) {
    return NextResponse.json(
      { ok: false, message: error instanceof Error ? error.message : "Invalid report period" },
      { status: 400 },
    );
  }

  const hourlyRate = Number.isFinite(body.hourlyRate) ? Math.max(0, Math.round(Number(body.hourlyRate))) : 3000;
  const expiresAt =
    Number.isFinite(body.expiresAtDays) && Number(body.expiresAtDays) > 0
      ? new Date(Date.now() + Math.round(Number(body.expiresAtDays)) * 24 * 60 * 60 * 1000)
      : null;
  const ids = await organizationIds(body.organizationId);
  const results = [];

  for (const organizationId of ids) {
    const result = await generateForOrganization({
      organizationId,
      periodStart,
      periodEnd,
      hourlyRate,
      expiresAt,
      force: Boolean(body.force),
    });
    const dispatchResult = body.dispatch === false
      ? null
      : await dispatchNotificationDeliveries({ organizationId, limit: 50 });
    results.push({ organizationId, ...result, dispatchResult });
  }

  return NextResponse.json({ ok: true, periodStart, periodEnd, results });
}
