import { NextResponse } from "next/server";

import { RiskLevel, RoadmapStatus, Role } from "@prisma/client";

import { requireExternalApiKey } from "@/lib/external-api";
import { prisma } from "@/lib/prisma";

function auditData(value: unknown) {
  return JSON.parse(JSON.stringify(value));
}

function requestIp(request: Request) {
  return request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || request.headers.get("x-real-ip");
}

function installedResponse(resourceType: string, resourceId: string) {
  return {
    resourceType,
    resourceId,
  };
}

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireExternalApiKey(request, "write:marketplace_installs");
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

  let resourceType = asset.assetType;
  let resourceId = asset.id;

  if (asset.assetType === "prompt_template") {
    const template = await prisma.promptTemplate.create({
      data: {
        organizationId: auth.key.organizationId,
        title: asset.title,
        workflow: asset.category,
        category: asset.targetIndustry,
        body: asset.content,
        caution:
          asset.usageGuide ||
          "クライアント未公開情報、個人情報、著作権・肖像権に関わる素材は社内ルールに沿って確認してください。",
        owner: `外部API: ${auth.key.name}`,
      },
    });
    resourceType = "prompt_template";
    resourceId = template.id;
  } else if (asset.assetType === "policy_rule") {
    const rule = await prisma.policyRule.create({
      data: {
        organizationId: auth.key.organizationId,
        title: asset.title,
        category: asset.category,
        body: `${asset.summary}\n\n${asset.content}\n\n${asset.usageGuide}`.trim(),
        severity: RiskLevel.MEDIUM,
      },
    });
    resourceType = "policy_rule";
    resourceId = rule.id;
  } else if (asset.assetType === "training_course") {
    const training = await prisma.trainingCourse.create({
      data: {
        organizationId: auth.key.organizationId,
        title: asset.title,
        description: `${asset.summary}\n\n${asset.content}\n\n${asset.usageGuide}`.trim(),
        requiredFor: Role.MEMBER,
      },
    });
    resourceType = "training_course";
    resourceId = training.id;
  } else if (asset.assetType === "roadmap_item") {
    const roadmapItem = await prisma.roadmapItem.create({
      data: {
        organizationId: auth.key.organizationId,
        title: asset.title,
        phase: asset.category,
        owner: `外部API: ${auth.key.name}`,
        status: RoadmapStatus.PLANNED,
        impact: `${asset.summary}\n\n${asset.usageGuide}`.trim(),
      },
    });
    resourceType = "roadmap_item";
    resourceId = roadmapItem.id;
  } else {
    return NextResponse.json({ ok: false, message: "Unsupported marketplace asset type" }, { status: 400 });
  }

  await prisma.auditLog.create({
    data: {
      organizationId: auth.key.organizationId,
      action: "EXTERNAL_MARKETPLACE_ASSET_INSTALLED",
      resourceType,
      resourceId,
      detail: `${auth.key.name} でマーケットプレイス資産を展開しました。`,
      afterData: auditData({
        apiKeyId: auth.key.id,
        keyPrefix: auth.key.keyPrefix,
        assetId: asset.id,
        assetType: asset.assetType,
        installedResourceType: resourceType,
        installedResourceId: resourceId,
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
    installed: installedResponse(resourceType, resourceId),
  });
}
