import { NextResponse } from "next/server";

import { assertCanExport, getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

function csvEscape(value: unknown) {
  const text = value instanceof Date ? value.toISOString() : String(value ?? "");
  return `"${text.replaceAll('"', '""')}"`;
}

function toCsv(headers: string[], rows: unknown[][]) {
  return [headers, ...rows].map((row) => row.map(csvEscape).join(",")).join("\n");
}

function csvResponse(filename: string, csv: string) {
  return new NextResponse(`\uFEFF${csv}`, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${filename}"`,
    },
  });
}

async function recordCsvExport(
  user: NonNullable<Awaited<ReturnType<typeof getCurrentUser>>>,
  type: string,
  request: Request,
) {
  const forwardedFor = request.headers.get("x-forwarded-for");

  await prisma.auditLog.create({
    data: {
      organizationId: user.organizationId,
      userId: user.id,
      action: "CSV_EXPORTED",
      resourceType: "csv_export",
      resourceId: type,
      detail: `${type} CSVを出力しました。`,
      afterData: { type },
      ipAddress: forwardedFor?.split(",")[0]?.trim() || request.headers.get("x-real-ip"),
      userAgent: request.headers.get("user-agent"),
    },
  });
}

export async function GET(
  request: Request,
  { params }: { params: Promise<{ type: string }> },
) {
  const user = await getCurrentUser();

  if (!user) {
    return NextResponse.json({ ok: false, message: "Unauthorized" }, { status: 401 });
  }

  try {
    assertCanExport(user.role);
  } catch {
    return NextResponse.json({ ok: false, message: "Forbidden" }, { status: 403 });
  }

  const { type } = await params;
  const orgWhere = { organizationId: user.organizationId };

  if (type === "usage-logs") {
    const logs = await prisma.usageLog.findMany({
      where: orgWhere,
      include: { user: true, tool: true, project: true, template: true, request: true },
      orderBy: { createdAt: "desc" },
    });
    await recordCsvExport(user, type, request);
    return csvResponse(
      "usage-logs.csv",
      toCsv(
        [
          "日時",
          "ユーザー",
          "業務種別",
          "AIツール",
          "案件",
          "テンプレート",
          "内容",
          "出力先",
          "削減時間(分)",
          "品質",
          "リスク事象",
        ],
        logs.map((log) => [
          log.createdAt,
          log.user.name,
          log.workType,
          log.tool?.name,
          log.project?.name,
          log.template?.title,
          log.description,
          log.outputDestination,
          log.minutesSaved,
          log.qualityScore,
          log.riskIncident ? "あり" : "なし",
        ]),
      ),
    );
  }

  if (type === "usage-requests") {
    const requests = await prisma.usageRequest.findMany({
      where: orgWhere,
      include: { applicant: true, reviewedBy: true, tool: true, project: true },
      orderBy: { createdAt: "desc" },
    });
    await recordCsvExport(user, type, request);
    return csvResponse(
      "usage-requests.csv",
      toCsv(
        [
          "申請日",
          "申請者",
          "ステータス",
          "タイトル",
          "目的",
          "AIツール",
          "案件",
          "入力データ",
          "クライアント確認",
          "法務/媒体審査",
          "権利確認",
          "承認者",
          "却下理由",
        ],
        requests.map((request) => [
          request.createdAt,
          request.applicant.name,
          request.status,
          request.title,
          request.purpose,
          request.tool?.name,
          request.project?.name,
          request.dataCategory,
          request.clientCheck ? "済" : "未",
          request.legalCheck ? "済" : "未",
          request.copyrightCheck ? "済" : "未",
          request.reviewedBy?.name,
          request.rejectionReason,
        ]),
      ),
    );
  }

  if (type === "effectiveness") {
    const logs = await prisma.usageLog.findMany({
      where: orgWhere,
      include: { project: true, tool: true },
    });
    const grouped = new Map<string, { minutes: number; count: number; quality: number }>();

    for (const log of logs) {
      const key = `${log.workType} / ${log.project?.name ?? "案件なし"}`;
      const current = grouped.get(key) ?? { minutes: 0, count: 0, quality: 0 };
      current.minutes += log.minutesSaved;
      current.count += 1;
      current.quality += log.qualityScore;
      grouped.set(key, current);
    }

    await recordCsvExport(user, type, request);
    return csvResponse(
      "effectiveness.csv",
      toCsv(
        ["業務/案件", "ログ件数", "削減時間(分)", "削減時間(h)", "平均品質"],
        Array.from(grouped.entries()).map(([key, value]) => [
          key,
          value.count,
          value.minutes,
          Math.round((value.minutes / 60) * 10) / 10,
          Math.round((value.quality / value.count) * 10) / 10,
        ]),
      ),
    );
  }

  if (type === "audit-logs") {
    const auditLogs = await prisma.auditLog.findMany({
      where: orgWhere,
      include: { user: true },
      orderBy: { createdAt: "desc" },
    });
    await recordCsvExport(user, type, request);
    return csvResponse(
      "audit-logs.csv",
      toCsv(
        [
          "日時",
          "ユーザー",
          "アクション",
          "リソース種別",
          "リソースID",
          "IPアドレス",
          "User-Agent",
          "詳細",
          "変更前JSON",
          "変更後JSON",
        ],
        auditLogs.map((auditLog) => [
          auditLog.createdAt,
          auditLog.user?.name,
          auditLog.action,
          auditLog.resourceType,
          auditLog.resourceId,
          auditLog.ipAddress,
          auditLog.userAgent,
          auditLog.detail,
          auditLog.beforeData ? JSON.stringify(auditLog.beforeData) : "",
          auditLog.afterData ? JSON.stringify(auditLog.afterData) : "",
        ]),
      ),
    );
  }

  if (type === "notification-deliveries") {
    const deliveries = await prisma.notificationDelivery.findMany({
      where: orgWhere,
      include: { notification: true, notificationChannel: true },
      orderBy: { createdAt: "desc" },
    });
    await recordCsvExport(user, type, request);
    return csvResponse(
      "notification-deliveries.csv",
      toCsv(
        [
          "作成日時",
          "キュー日時",
          "送信日時",
          "チャネル名",
          "チャネル種別",
          "ステータス",
          "通知タイトル",
          "通知本文",
          "エラー",
          "payload JSON",
        ],
        deliveries.map((delivery) => [
          delivery.createdAt,
          delivery.queuedAt,
          delivery.deliveredAt,
          delivery.notificationChannel.name,
          delivery.channelType,
          delivery.status,
          delivery.notification?.title,
          delivery.notification?.body,
          delivery.errorMessage,
          delivery.payload ? JSON.stringify(delivery.payload) : "",
        ]),
      ),
    );
  }

  if (type === "billing-events") {
    const events = await prisma.billingEvent.findMany({
      where: orgWhere,
      orderBy: { createdAt: "desc" },
    });
    await recordCsvExport(user, type, request);
    return csvResponse(
      "billing-events.csv",
      toCsv(
        [
          "受信日時",
          "処理日時",
          "provider",
          "externalEventId",
          "eventType",
          "ステータス",
          "externalCustomerId",
          "externalSubscriptionId",
          "金額",
          "通貨",
          "エラー",
          "payload JSON",
        ],
        events.map((event) => [
          event.createdAt,
          event.processedAt,
          event.provider,
          event.externalEventId,
          event.eventType,
          event.status,
          event.externalCustomerId,
          event.externalSubscriptionId,
          event.amount,
          event.currency,
          event.errorMessage,
          JSON.stringify(event.payload),
        ]),
      ),
    );
  }

  return NextResponse.json({ ok: false, message: "Unknown export type" }, { status: 404 });
}
