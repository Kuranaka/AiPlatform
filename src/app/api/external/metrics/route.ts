import { NextResponse } from "next/server";

import { requireExternalApiKey } from "@/lib/external-api";
import { prisma } from "@/lib/prisma";

function auditData(value: unknown) {
  return JSON.parse(JSON.stringify(value));
}

function requestIp(request: Request) {
  return request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || request.headers.get("x-real-ip");
}

function parseDate(value: string | null, fallback: Date) {
  if (!value) return fallback;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? fallback : date;
}

function startOfMonth(date: Date) {
  return new Date(date.getFullYear(), date.getMonth(), 1);
}

function endOfDay(date: Date) {
  const copy = new Date(date);
  copy.setHours(23, 59, 59, 999);
  return copy;
}

function groupTotals<T>(items: T[], keyOf: (item: T) => string, valueOf: (item: T) => number = () => 1) {
  const totals = new Map<string, number>();
  for (const item of items) {
    const key = keyOf(item);
    totals.set(key, (totals.get(key) ?? 0) + valueOf(item));
  }
  return Array.from(totals.entries())
    .map(([label, value]) => ({ label, value }))
    .sort((a, b) => b.value - a.value)
    .slice(0, 20);
}

export async function GET(request: Request) {
  const auth = await requireExternalApiKey(request, "read:metrics");
  if (!auth.ok) {
    return NextResponse.json({ ok: false, message: auth.message }, { status: auth.status });
  }

  const url = new URL(request.url);
  const now = new Date();
  const periodStart = parseDate(url.searchParams.get("periodStart"), startOfMonth(now));
  const periodEnd = endOfDay(parseDate(url.searchParams.get("periodEnd"), now));
  const hourlyRate = Math.min(Math.max(Number(url.searchParams.get("hourlyRate") ?? 5000), 0), 1000000);

  const [logs, requests, creativeReviews, trainingCompletions, users, subscription] = await Promise.all([
    prisma.usageLog.findMany({
      where: {
        organizationId: auth.key.organizationId,
        createdAt: { gte: periodStart, lte: periodEnd },
      },
      include: {
        user: { select: { id: true, department: true } },
        tool: { select: { name: true, riskLevel: true } },
        project: { select: { client: { select: { name: true } } } },
        template: { select: { title: true } },
      },
    }),
    prisma.usageRequest.findMany({
      where: {
        organizationId: auth.key.organizationId,
        createdAt: { gte: periodStart, lte: periodEnd },
      },
    }),
    prisma.creativeReview.findMany({
      where: {
        organizationId: auth.key.organizationId,
        createdAt: { gte: periodStart, lte: periodEnd },
      },
      include: { findings: true },
    }),
    prisma.trainingCompletion.findMany({
      where: {
        user: { organizationId: auth.key.organizationId },
      },
    }),
    prisma.user.findMany({
      where: { organizationId: auth.key.organizationId },
      select: { id: true, department: true, role: true },
    }),
    prisma.organizationSubscription.findUnique({
      where: { organizationId: auth.key.organizationId },
      include: { billingPlan: true },
    }),
  ]);

  const minutesSaved = logs.reduce((sum, log) => sum + log.minutesSaved, 0);
  const hoursSaved = Math.round((minutesSaved / 60) * 10) / 10;
  const estimatedCostSaved = Math.round(hoursSaved * hourlyRate);
  const qualityScore =
    logs.length > 0 ? Math.round((logs.reduce((sum, log) => sum + log.qualityScore, 0) / logs.length) * 10) / 10 : 0;
  const activeUsers = new Set(logs.map((log) => log.userId)).size;
  const highRiskLogs = logs.filter((log) => log.riskIncident || log.tool?.riskLevel === "HIGH").length;
  const unreviewedLogs = logs.filter((log) => !log.humanReviewed).length;
  const approvedRequests = requests.filter((usageRequest) => usageRequest.status === "APPROVED").length;
  const rejectedRequests = requests.filter((usageRequest) => usageRequest.status === "REJECTED").length;
  const pendingRequests = requests.filter((usageRequest) => usageRequest.status === "PENDING").length;
  const highRiskCreativeReviews = creativeReviews.filter((review) => review.overallRiskLevel === "high").length;
  const creativeHumanReviewRecommended = creativeReviews.filter((review) =>
    review.findings.some((finding) => finding.requiresHumanReview),
  ).length;
  const completedTrainingUsers = new Set(
    trainingCompletions.filter((completion) => completion.status === "COMPLETED").map((completion) => completion.userId),
  ).size;

  await prisma.auditLog.create({
    data: {
      organizationId: auth.key.organizationId,
      action: "EXTERNAL_METRICS_VIEWED",
      resourceType: "external_api",
      resourceId: auth.key.id,
      detail: `${auth.key.name} でAI活用KPI APIを参照しました。`,
      afterData: auditData({
        apiKeyId: auth.key.id,
        keyPrefix: auth.key.keyPrefix,
        periodStart,
        periodEnd,
        usageLogs: logs.length,
        activeUsers,
      }),
      ipAddress: requestIp(request),
      userAgent: request.headers.get("user-agent"),
    },
  });

  return NextResponse.json({
    ok: true,
    organization: { id: auth.key.organizationId, name: auth.key.organization.name },
    period: {
      start: periodStart.toISOString(),
      end: periodEnd.toISOString(),
      hourlyRate,
    },
    productMetrics: {
      planCode: subscription?.billingPlan.code ?? null,
      planName: subscription?.billingPlan.name ?? null,
      subscriptionStatus: subscription?.status ?? null,
      currentSeats: subscription?.currentSeats ?? null,
      seatLimit: subscription?.seatLimit ?? null,
      monthlyPrice: subscription?.billingPlan.monthlyPrice ?? null,
      estimatedMrr: subscription ? subscription.billingPlan.monthlyPrice : 0,
      activeUsers,
      totalUsers: users.length,
      usageLogs: logs.length,
      usageRequests: requests.length,
      trainingCompletedUsers: completedTrainingUsers,
    },
    adoptionMetrics: {
      minutesSaved,
      hoursSaved,
      estimatedCostSaved,
      qualityScore,
      requestStatus: {
        pending: pendingRequests,
        approved: approvedRequests,
        rejected: rejectedRequests,
      },
      highRiskLogs,
      unreviewedLogs,
      creativeReviews: creativeReviews.length,
      highRiskCreativeReviews,
      creativeHumanReviewRecommended,
    },
    breakdowns: {
      departments: groupTotals(logs, (log) => log.user.department || "部署未設定", (log) => log.minutesSaved),
      workTypes: groupTotals(logs, (log) => log.workType, (log) => log.minutesSaved),
      tools: groupTotals(logs, (log) => log.tool?.name ?? "ツール未選択"),
      templates: groupTotals(logs, (log) => log.template?.title ?? "テンプレート未選択"),
      clients: groupTotals(logs, (log) => log.project?.client.name ?? "クライアント未選択"),
    },
  });
}
