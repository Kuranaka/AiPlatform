import { NextResponse } from "next/server";

import { prisma } from "@/lib/prisma";

function isGoogleOidcSetting(setting: { name: string; issuer: string | null }) {
  const name = setting.name.toLowerCase();
  const issuer = setting.issuer?.toLowerCase() ?? "";
  return name.includes("google") || issuer === "https://accounts.google.com" || issuer.includes("accounts.google.com");
}

export async function GET(request: Request) {
  const url = new URL(request.url);
  const settingId = url.searchParams.get("settingId")?.trim();
  const domain = url.searchParams.get("domain")?.trim().toLowerCase();

  if (settingId || domain) {
    const oidcUrl = new URL("/api/auth/oidc/start", request.url);
    if (settingId) oidcUrl.searchParams.set("settingId", settingId);
    if (domain) oidcUrl.searchParams.set("domain", domain);
    return NextResponse.redirect(oidcUrl);
  }

  const settings = await prisma.ssoSetting.findMany({
    where: {
      enabled: true,
      providerType: "oidc",
    },
    orderBy: { createdAt: "asc" },
    select: {
      id: true,
      name: true,
      issuer: true,
    },
  });
  const googleSetting = settings.find(isGoogleOidcSetting);

  if (!googleSetting) {
    return NextResponse.redirect(new URL("/login?ssoError=google_not_configured", request.url));
  }

  const oidcUrl = new URL("/api/auth/oidc/start", request.url);
  oidcUrl.searchParams.set("settingId", googleSetting.id);
  return NextResponse.redirect(oidcUrl);
}
