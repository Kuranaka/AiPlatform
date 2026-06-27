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

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireExternalApiKey(request, "read:marketplace_assets");
  if (!auth.ok) {
    return NextResponse.json({ ok: false, message: auth.message }, { status: auth.status });
  }

  const { id } = await params;
  const asset = await prisma.marketplaceAsset.findFirst({
    where: {
      id,
      organizationId: auth.key.organizationId,
      status: "published",
    },
  });

  if (!asset) {
    return NextResponse.json({ ok: false, message: "Marketplace asset not found" }, { status: 404 });
  }

  await prisma.auditLog.create({
    data: {
      organizationId: auth.key.organizationId,
      action: "EXTERNAL_MARKETPLACE_ASSET_VIEWED",
      resourceType: "marketplace_asset",
      resourceId: asset.id,
      detail: `${auth.key.name} でマーケットプレイス資産詳細APIを参照しました。`,
      afterData: auditData({
        apiKeyId: auth.key.id,
        keyPrefix: auth.key.keyPrefix,
        assetId: asset.id,
        assetType: asset.assetType,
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
    marketplaceAsset: serializeAsset(asset),
  });
}
