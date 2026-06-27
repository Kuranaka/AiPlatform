import { NextResponse } from "next/server";

import { requireExternalApiKey } from "@/lib/external-api";
import { prisma } from "@/lib/prisma";

function auditData(value: unknown) {
  return JSON.parse(JSON.stringify(value));
}

function requestIp(request: Request) {
  return request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || request.headers.get("x-real-ip");
}

function serializeAsset(asset: {
  id: string;
  assetType: string;
  title: string;
  category: string;
  targetIndustry: string;
  summary: string;
  content: string;
  usageGuide: string;
  tags: string;
  priceTier: string;
  status: string;
  sourceType: string | null;
  sourceId: string | null;
  createdAt: Date;
  updatedAt: Date;
}) {
  return {
    id: asset.id,
    assetType: asset.assetType,
    title: asset.title,
    category: asset.category,
    targetIndustry: asset.targetIndustry,
    summary: asset.summary,
    content: asset.content,
    usageGuide: asset.usageGuide,
    tags: asset.tags
      .split(",")
      .map((tag) => tag.trim())
      .filter(Boolean),
    priceTier: asset.priceTier,
    status: asset.status,
    sourceType: asset.sourceType,
    sourceId: asset.sourceId,
    createdAt: asset.createdAt.toISOString(),
    updatedAt: asset.updatedAt.toISOString(),
  };
}

export async function GET(request: Request) {
  const auth = await requireExternalApiKey(request, "read:marketplace_assets");
  if (!auth.ok) {
    return NextResponse.json({ ok: false, message: auth.message }, { status: auth.status });
  }

  const url = new URL(request.url);
  const limit = Math.min(Math.max(Number(url.searchParams.get("limit") ?? 50), 1), 100);
  const assetType = url.searchParams.get("assetType")?.trim();
  const category = url.searchParams.get("category")?.trim();
  const q = url.searchParams.get("q")?.trim();

  const assets = await prisma.marketplaceAsset.findMany({
    where: {
      organizationId: auth.key.organizationId,
      status: "published",
      ...(assetType ? { assetType } : {}),
      ...(category ? { category } : {}),
      ...(q
        ? {
            OR: [
              { title: { contains: q, mode: "insensitive" } },
              { category: { contains: q, mode: "insensitive" } },
              { targetIndustry: { contains: q, mode: "insensitive" } },
              { summary: { contains: q, mode: "insensitive" } },
              { tags: { contains: q, mode: "insensitive" } },
            ],
          }
        : {}),
    },
    orderBy: [{ category: "asc" }, { title: "asc" }],
    take: limit,
  });

  await prisma.auditLog.create({
    data: {
      organizationId: auth.key.organizationId,
      action: "EXTERNAL_MARKETPLACE_ASSETS_LISTED",
      resourceType: "external_api",
      resourceId: auth.key.id,
      detail: `${auth.key.name} でマーケットプレイス資産一覧APIを参照しました。`,
      afterData: auditData({
        apiKeyId: auth.key.id,
        keyPrefix: auth.key.keyPrefix,
        limit,
        assetType: assetType || null,
        category: category || null,
        q: q || null,
        status: "published",
        resultCount: assets.length,
      }),
      ipAddress: requestIp(request),
      userAgent: request.headers.get("user-agent"),
    },
  });

  return NextResponse.json({
    ok: true,
    organization: {
      id: auth.key.organizationId,
      name: auth.key.organization.name,
    },
    marketplaceAssets: assets.map(serializeAsset),
  });
}
