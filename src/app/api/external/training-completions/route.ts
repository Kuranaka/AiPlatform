import { Role, TrainingStatus } from "@prisma/client";
import { NextResponse } from "next/server";

import { requireExternalApiKey } from "@/lib/external-api";
import { prisma } from "@/lib/prisma";

const allowedStatuses = new Set(Object.values(TrainingStatus));

type CompletionBody = {
  courseId?: unknown;
  userId?: unknown;
  userEmail?: unknown;
  status?: unknown;
  completedAt?: unknown;
};

function auditData(value: unknown) {
  return JSON.parse(JSON.stringify(value));
}

function requestIp(request: Request) {
  return request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || request.headers.get("x-real-ip");
}

function text(value: unknown) {
  return typeof value === "string" ? value.trim() : "";
}

function optionalText(value: unknown) {
  const normalized = text(value);
  return normalized || null;
}

function parseDate(value: unknown) {
  const raw = text(value);
  if (!raw) return null;
  const date = new Date(raw);
  return Number.isNaN(date.getTime()) ? null : date;
}

async function parseBody(request: Request) {
  try {
    return (await request.json()) as CompletionBody;
  } catch {
    return null;
  }
}

function normalizeStatus(value: unknown) {
  const status = text(value).toUpperCase();
  return allowedStatuses.has(status as TrainingStatus) ? (status as TrainingStatus) : null;
}

function serializeCompletion(completion: {
  id: string;
  status: TrainingStatus;
  completedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
  user: { id: string; name: string; email: string; role: Role; department: string };
  course: { id: string; title: string; requiredFor: Role | null };
}) {
  return {
    id: completion.id,
    status: completion.status,
    completedAt: completion.completedAt?.toISOString() ?? null,
    user: completion.user,
    course: completion.course,
    createdAt: completion.createdAt.toISOString(),
    updatedAt: completion.updatedAt.toISOString(),
  };
}

export async function GET(request: Request) {
  const auth = await requireExternalApiKey(request, "read:training");
  if (!auth.ok) {
    return NextResponse.json({ ok: false, message: auth.message }, { status: auth.status });
  }

  const url = new URL(request.url);
  const limit = Math.min(Math.max(Number(url.searchParams.get("limit") ?? 100), 1), 100);
  const courseId = url.searchParams.get("courseId")?.trim();
  const userId = url.searchParams.get("userId")?.trim();
  const status = normalizeStatus(url.searchParams.get("status"));

  const completions = await prisma.trainingCompletion.findMany({
    where: {
      ...(courseId ? { courseId } : {}),
      ...(userId ? { userId } : {}),
      ...(status ? { status } : {}),
      course: { organizationId: auth.key.organizationId },
      user: { organizationId: auth.key.organizationId },
    },
    include: {
      user: { select: { id: true, name: true, email: true, role: true, department: true } },
      course: { select: { id: true, title: true, requiredFor: true } },
    },
    orderBy: { updatedAt: "desc" },
    take: limit,
  });

  await prisma.auditLog.create({
    data: {
      organizationId: auth.key.organizationId,
      action: "EXTERNAL_TRAINING_COMPLETIONS_LISTED",
      resourceType: "external_api",
      resourceId: auth.key.id,
      detail: `${auth.key.name} で研修完了状況APIを参照しました。`,
      afterData: auditData({
        apiKeyId: auth.key.id,
        keyPrefix: auth.key.keyPrefix,
        courseId: courseId || null,
        userId: userId || null,
        status,
        resultCount: completions.length,
      }),
      ipAddress: requestIp(request),
      userAgent: request.headers.get("user-agent"),
    },
  });

  return NextResponse.json({
    ok: true,
    organization: { id: auth.key.organizationId, name: auth.key.organization.name },
    trainingCompletions: completions.map(serializeCompletion),
  });
}

export async function POST(request: Request) {
  const auth = await requireExternalApiKey(request, "write:training_completions");
  if (!auth.ok) {
    return NextResponse.json({ ok: false, message: auth.message }, { status: auth.status });
  }

  const body = await parseBody(request);
  if (!body) {
    return NextResponse.json({ ok: false, message: "Invalid JSON body" }, { status: 400 });
  }

  const courseId = optionalText(body.courseId);
  const userId = optionalText(body.userId);
  const userEmail = optionalText(body.userEmail)?.toLowerCase() ?? null;
  const status = normalizeStatus(body.status);
  if (!courseId || (!userId && !userEmail) || !status) {
    return NextResponse.json(
      { ok: false, message: "courseId, userId or userEmail, and valid status are required" },
      { status: 400 },
    );
  }

  const [course, user] = await Promise.all([
    prisma.trainingCourse.findFirst({ where: { id: courseId, organizationId: auth.key.organizationId } }),
    prisma.user.findFirst({
      where: {
        organizationId: auth.key.organizationId,
        ...(userId ? { id: userId } : { email: userEmail ?? "" }),
      },
      select: { id: true, name: true, email: true, role: true, department: true },
    }),
  ]);
  if (!course) return NextResponse.json({ ok: false, message: "Training course not found" }, { status: 404 });
  if (!user) return NextResponse.json({ ok: false, message: "User not found in API key organization" }, { status: 404 });
  if (course.requiredFor && course.requiredFor !== user.role) {
    return NextResponse.json({ ok: false, message: "Training course is not targeted to this user role" }, { status: 400 });
  }

  const existing = await prisma.trainingCompletion.findUnique({
    where: { userId_courseId: { userId: user.id, courseId: course.id } },
  });
  const requestedCompletedAt = parseDate(body.completedAt);
  const completedAt = status === TrainingStatus.COMPLETED ? (requestedCompletedAt ?? new Date()) : null;
  const completion = await prisma.trainingCompletion.upsert({
    where: { userId_courseId: { userId: user.id, courseId: course.id } },
    create: { userId: user.id, courseId: course.id, status, completedAt },
    update: { status, completedAt },
    include: {
      user: { select: { id: true, name: true, email: true, role: true, department: true } },
      course: { select: { id: true, title: true, requiredFor: true } },
    },
  });

  await prisma.auditLog.create({
    data: {
      organizationId: auth.key.organizationId,
      userId: user.id,
      action: "EXTERNAL_TRAINING_COMPLETION_UPDATED",
      resourceType: "training_completion",
      resourceId: completion.id,
      detail: `${auth.key.name} で研修完了状況を外部APIから同期しました。`,
      beforeData: existing ? auditData(existing) : undefined,
      afterData: auditData({
        apiKeyId: auth.key.id,
        keyPrefix: auth.key.keyPrefix,
        trainingCompletionId: completion.id,
        courseId: course.id,
        userId: user.id,
        status,
        completedAt,
      }),
      ipAddress: requestIp(request),
      userAgent: request.headers.get("user-agent"),
    },
  });

  return NextResponse.json(
    {
      ok: true,
      organization: { id: auth.key.organizationId, name: auth.key.organization.name },
      trainingCompletion: serializeCompletion(completion),
    },
    { status: existing ? 200 : 201 },
  );
}
