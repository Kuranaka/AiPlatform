import { NextResponse } from "next/server";

import { requireExternalApiKey } from "@/lib/external-api";
import { prisma } from "@/lib/prisma";

function auditData(value: unknown) {
  return JSON.parse(JSON.stringify(value));
}

function requestIp(request: Request) {
  return request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || request.headers.get("x-real-ip");
}

function serializeCourse(course: {
  id: string;
  title: string;
  description: string;
  requiredFor: string | null;
  createdAt: Date;
  updatedAt: Date;
  completions: Array<{
    id: string;
    status: string;
    completedAt: Date | null;
    updatedAt: Date;
    user: { id: string; name: string; email: string; role: string; department: string };
  }>;
}) {
  return {
    id: course.id,
    title: course.title,
    description: course.description,
    requiredFor: course.requiredFor,
    completions: course.completions.map((completion) => ({
      id: completion.id,
      status: completion.status,
      completedAt: completion.completedAt?.toISOString() ?? null,
      updatedAt: completion.updatedAt.toISOString(),
      user: completion.user,
    })),
    createdAt: course.createdAt.toISOString(),
    updatedAt: course.updatedAt.toISOString(),
  };
}

export async function GET(request: Request) {
  const auth = await requireExternalApiKey(request, "read:training");
  if (!auth.ok) {
    return NextResponse.json({ ok: false, message: auth.message }, { status: auth.status });
  }

  const url = new URL(request.url);
  const limit = Math.min(Math.max(Number(url.searchParams.get("limit") ?? 100), 1), 100);
  const requiredFor = url.searchParams.get("requiredFor")?.trim().toUpperCase();
  const includeCompletions = url.searchParams.get("includeCompletions") === "true";

  const courses = await prisma.trainingCourse.findMany({
    where: {
      organizationId: auth.key.organizationId,
      ...(requiredFor ? { OR: [{ requiredFor: null }, { requiredFor: requiredFor as never }] } : {}),
    },
    include: {
      completions: {
        include: { user: { select: { id: true, name: true, email: true, role: true, department: true } } },
        orderBy: { updatedAt: "desc" },
      },
    },
    orderBy: { createdAt: "desc" },
    take: limit,
  });

  await prisma.auditLog.create({
    data: {
      organizationId: auth.key.organizationId,
      action: "EXTERNAL_TRAINING_COURSES_LISTED",
      resourceType: "external_api",
      resourceId: auth.key.id,
      detail: `${auth.key.name} で研修コース一覧APIを参照しました。`,
      afterData: auditData({
        apiKeyId: auth.key.id,
        keyPrefix: auth.key.keyPrefix,
        limit,
        requiredFor: requiredFor || null,
        includeCompletions,
        resultCount: courses.length,
      }),
      ipAddress: requestIp(request),
      userAgent: request.headers.get("user-agent"),
    },
  });

  return NextResponse.json({
    ok: true,
    organization: { id: auth.key.organizationId, name: auth.key.organization.name },
    trainingCourses: courses.map((course) => serializeCourse({ ...course, completions: includeCompletions ? course.completions : [] })),
  });
}
