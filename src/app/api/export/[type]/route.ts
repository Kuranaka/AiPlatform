import { NextResponse } from "next/server";

import { getCurrentUser } from "@/lib/auth";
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

async function recordCsvExport(user: NonNullable<Awaited<ReturnType<typeof getCurrentUser>>>, type: string) {
  await prisma.auditLog.create({
    data: {
      organizationId: user.organizationId,
      userId: user.id,
      action: "CSV_EXPORTED",
      resourceType: "csv_export",
      resourceId: type,
      detail: `${type} CSVを出力しました。`,
    },
  });
}

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ type: string }> },
) {
  const user = await getCurrentUser();

  if (!user) {
    return NextResponse.json({ ok: false, message: "Unauthorized" }, { status: 401 });
  }

  const { type } = await params;
  const orgWhere = { organizationId: user.organizationId };
  const ownWhere = user.role === "ADMIN" ? orgWhere : { ...orgWhere, userId: user.id };

  if (type === "usage-logs") {
    const logs = await prisma.usageLog.findMany({
      where: ownWhere,
      include: { user: true, tool: true, project: true, template: true, request: true },
      orderBy: { createdAt: "desc" },
    });
    await recordCsvExport(user, type);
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
      where: user.role === "ADMIN" ? orgWhere : { ...orgWhere, applicantId: user.id },
      include: { applicant: true, reviewedBy: true, tool: true, project: true },
      orderBy: { createdAt: "desc" },
    });
    await recordCsvExport(user, type);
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
      where: ownWhere,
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

    await recordCsvExport(user, type);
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

  return NextResponse.json({ ok: false, message: "Unknown export type" }, { status: 404 });
}
