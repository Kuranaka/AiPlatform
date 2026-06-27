import { prisma } from "@/lib/prisma";

type ReportAuditAction =
  | "PUBLIC_REPORT_VIEWED"
  | "PUBLIC_REPORT_PDF_DOWNLOADED"
  | "PUBLIC_REPORT_ACCESS_GRANTED"
  | "PUBLIC_REPORT_ACCESS_DENIED";

type ReportAuditSnapshot = {
  id: string;
  organizationId: string;
  title: string;
  shareToken: string;
};

function auditData(value: unknown) {
  return JSON.parse(JSON.stringify(value));
}

function requestIp(headers: Headers) {
  return headers.get("x-forwarded-for")?.split(",")[0]?.trim() || headers.get("x-real-ip");
}

export async function writePublicReportAuditLog({
  snapshot,
  headers,
  action,
}: {
  snapshot: ReportAuditSnapshot;
  headers: Headers;
  action: ReportAuditAction;
}) {
  const detailMap: Record<ReportAuditAction, string> = {
    PUBLIC_REPORT_VIEWED: `共有レポート ${snapshot.title} が公開URLから閲覧されました。`,
    PUBLIC_REPORT_PDF_DOWNLOADED: `共有レポート ${snapshot.title} のPDFが公開URLからダウンロードされました。`,
    PUBLIC_REPORT_ACCESS_GRANTED: `共有レポート ${snapshot.title} のアクセスコード認証に成功しました。`,
    PUBLIC_REPORT_ACCESS_DENIED: `共有レポート ${snapshot.title} のアクセスコード認証に失敗しました。`,
  };

  await prisma.auditLog.create({
    data: {
      organizationId: snapshot.organizationId,
      action,
      resourceType: "report_snapshot",
      resourceId: snapshot.id,
      detail: detailMap[action],
      afterData: auditData({
        reportSnapshotId: snapshot.id,
        shareToken: snapshot.shareToken,
      }),
      ipAddress: requestIp(headers),
      userAgent: headers.get("user-agent"),
    },
  });
}
