import { NextResponse } from "next/server";

import { buildReportPdf } from "@/lib/report-pdf";
import { prisma } from "@/lib/prisma";
import { writePublicReportAuditLog } from "@/lib/report-audit";
import { reportAccessGrantCookieName, verifyReportAccessGrant } from "@/lib/report-access";

type ReportMetricValue = string | number | boolean | null | undefined;
type ReportRow = { label: string; value: number };

function asRecord(value: unknown): Record<string, ReportMetricValue> {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, ReportMetricValue>)
    : {};
}

function asBreakdowns(value: unknown): Record<string, ReportRow[]> {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, ReportRow[]>)
    : {};
}

function asSuggestions(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((item): item is string => typeof item === "string") : [];
}

function filenameSafe(value: string) {
  return value.replace(/[\\/:*?"<>|]/g, "_").slice(0, 80) || "monthly-ai-report";
}

function cookieValue(request: Request, name: string) {
  const cookieHeader = request.headers.get("cookie") ?? "";
  for (const cookie of cookieHeader.split(";")) {
    const [rawName, ...rawValue] = cookie.trim().split("=");
    if (rawName === name) {
      return decodeURIComponent(rawValue.join("="));
    }
  }
  return "";
}

export async function GET(
  request: Request,
  {
    params,
  }: {
    params: Promise<{ token: string }>;
  },
) {
  const { token } = await params;
  const snapshot = await prisma.reportSnapshot.findUnique({
    where: { shareToken: token },
    include: { organization: true, createdBy: true },
  });

  if (!snapshot || snapshot.status !== "published") {
    return NextResponse.json({ ok: false, message: "Report was not found" }, { status: 404 });
  }

  if (snapshot.expiresAt && snapshot.expiresAt < new Date()) {
    return NextResponse.json({ ok: false, message: "Report has expired" }, { status: 404 });
  }

  const accessGranted =
    !snapshot.accessCodeHash ||
    verifyReportAccessGrant(
      snapshot.shareToken,
      cookieValue(request, reportAccessGrantCookieName(snapshot.shareToken)),
    );
  if (!accessGranted) {
    return NextResponse.json({ ok: false, message: "Access code is required" }, { status: 403 });
  }
  await writePublicReportAuditLog({
    snapshot,
    headers: request.headers,
    action: "PUBLIC_REPORT_PDF_DOWNLOADED",
  });

  const pdf = buildReportPdf({
    title: snapshot.title,
    organizationName: snapshot.organization.name,
    periodStart: snapshot.periodStart,
    periodEnd: snapshot.periodEnd,
    createdByName: snapshot.createdBy?.name,
    summary: snapshot.summary,
    metrics: asRecord(snapshot.metrics),
    breakdowns: asBreakdowns(snapshot.breakdowns),
    suggestions: asSuggestions(snapshot.suggestions),
  });

  const filename = `${filenameSafe(snapshot.title)}.pdf`;

  return new NextResponse(pdf, {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename*=UTF-8''${encodeURIComponent(filename)}`,
      "Cache-Control": "no-store",
    },
  });
}
