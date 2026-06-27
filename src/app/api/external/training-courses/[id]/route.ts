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

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireExternalApiKey(request, "read:training");
  if (!auth.ok) {
    return NextResponse.json({ ok: false, message: auth.message }, { status: auth.status });
  }

  const { id } = await params;
  const course = await prisma.trainingCourse.findFirst({
    where: { id, organizationId: auth.key.organizationId },
    include: {
      completions: {
        include: { user: { select: { id: true, name: true, email: true, role: true, department: true } } },
        orderBy: { updatedAt: "desc" },
      },
    },
  });

  if (!course) {
    return NextResponse.json({ ok: false, message: "Training course not found" }, { status: 404 });
  }

  await prisma.auditLog.create({
    data: {
      organizationId: auth.key.organizationId,
      action: "EXTERNAL_TRAINING_COURSE_VIEWED",
      resourceType: "training_course",
      resourceId: course.id,
      detail: `${auth.key.name} で研修コース詳細APIを参照しました。`,
      afterData: auditData({
        apiKeyId: auth.key.id,
        keyPrefix: auth.key.keyPrefix,
        trainingCourseId: course.id,
        completionCount: course.completions.length,
      }),
      ipAddress: requestIp(request),
      userAgent: request.headers.get("user-agent"),
    },
  });

  return NextResponse.json({
    ok: true,
    organization: { id: auth.key.organizationId, name: auth.key.organization.name },
    trainingCourse: serializeCourse(course),
  });
}
