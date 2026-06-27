import { NextResponse } from "next/server";

import { prisma } from "@/lib/prisma";
import { writePublicReportAuditLog } from "@/lib/report-audit";
import {
  createReportAccessGrant,
  normalizeReportAccessCode,
  reportAccessGrantCookieName,
  REPORT_ACCESS_GRANT_MAX_AGE_SECONDS,
  verifyReportAccessCode,
} from "@/lib/report-access";

export async function POST(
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
    select: {
      id: true,
      organizationId: true,
      title: true,
      shareToken: true,
      accessCodeHash: true,
      expiresAt: true,
      status: true,
    },
  });

  const reportUrl = new URL(`/reports/${token}`, request.url);
  const failureUrl = new URL(`/reports/${token}?accessError=1`, request.url);

  if (!snapshot || snapshot.status !== "published" || (snapshot.expiresAt && snapshot.expiresAt < new Date())) {
    return NextResponse.redirect(failureUrl, { status: 303 });
  }

  const formData = await request.formData();
  const code = normalizeReportAccessCode(formData.get("code"));
  if (!verifyReportAccessCode(snapshot.accessCodeHash, code)) {
    await writePublicReportAuditLog({
      snapshot,
      headers: request.headers,
      action: "PUBLIC_REPORT_ACCESS_DENIED",
    });
    return NextResponse.redirect(failureUrl, { status: 303 });
  }
  await writePublicReportAuditLog({
    snapshot,
    headers: request.headers,
    action: "PUBLIC_REPORT_ACCESS_GRANTED",
  });

  const response = NextResponse.redirect(reportUrl, { status: 303 });
  response.cookies.set(reportAccessGrantCookieName(token), createReportAccessGrant(token), {
    httpOnly: true,
    sameSite: "lax",
    path: `/reports/${token}`,
    maxAge: REPORT_ACCESS_GRANT_MAX_AGE_SECONDS,
    secure: process.env.NODE_ENV === "production" || new URL(request.url).protocol === "https:",
  });
  return response;
}
