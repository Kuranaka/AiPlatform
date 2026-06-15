"use server";

import {
  RequestStatus,
  RiskLevel,
  RoadmapStatus,
  Role,
  TrainingStatus,
} from "@prisma/client";
import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";

import { assertAdmin, requireUser, SESSION_COOKIE } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

type EntityKind =
  | "assessment"
  | "workflow"
  | "roadmap"
  | "tool"
  | "policy"
  | "client"
  | "project"
  | "template"
  | "training"
  | "request"
  | "log";

function text(formData: FormData, key: string) {
  return String(formData.get(key) ?? "").trim();
}

function numberValue(formData: FormData, key: string, fallback = 0) {
  const value = Number(formData.get(key));
  return Number.isFinite(value) ? value : fallback;
}

function boolValue(formData: FormData, key: string) {
  return formData.get(key) === "on";
}

function optionalDate(formData: FormData, key: string) {
  const value = text(formData, key);
  return value ? new Date(value) : null;
}

function optionalId(formData: FormData, key: string) {
  const value = text(formData, key);
  return value || null;
}

function refresh() {
  revalidatePath("/");
}

async function writeAuditLog({
  organizationId,
  userId,
  action,
  resourceType,
  resourceId,
  detail,
}: {
  organizationId: string;
  userId?: string | null;
  action: string;
  resourceType: string;
  resourceId?: string | null;
  detail: string;
}) {
  await prisma.auditLog.create({
    data: {
      organizationId,
      userId,
      action,
      resourceType,
      resourceId,
      detail,
    },
  });
}

export async function login(formData: FormData) {
  const email = text(formData, "email");
  const password = text(formData, "password");
  const user = await prisma.user.findUnique({ where: { email } });

  if (!user || user.password !== password) {
    redirect("/login?error=1");
  }

  const cookieStore = await cookies();
  cookieStore.set(SESSION_COOKIE, user.id, {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 24 * 7,
  });

  await writeAuditLog({
    organizationId: user.organizationId,
    userId: user.id,
    action: "LOGIN",
    resourceType: "session",
    resourceId: user.id,
    detail: `${user.name} がログインしました。`,
  });

  redirect("/");
}

export async function logout() {
  const cookieStore = await cookies();
  cookieStore.delete(SESSION_COOKIE);
  redirect("/login");
}

export async function createAssessment(formData: FormData) {
  const user = await requireUser();
  assertAdmin(user.role);

  await prisma.assessment.create({
    data: {
      organizationId: user.organizationId,
      category: text(formData, "category"),
      score: numberValue(formData, "score"),
      note: text(formData, "note"),
      recommendation: text(formData, "recommendation"),
      createdById: user.id,
    },
  });
  refresh();
}

export async function updateAssessment(formData: FormData) {
  const user = await requireUser();
  assertAdmin(user.role);

  await prisma.assessment.update({
    where: { id: text(formData, "id"), organizationId: user.organizationId },
    data: {
      category: text(formData, "category"),
      score: numberValue(formData, "score"),
      note: text(formData, "note"),
      recommendation: text(formData, "recommendation"),
    },
  });
  refresh();
}

export async function createWorkflow(formData: FormData) {
  const user = await requireUser();
  assertAdmin(user.role);

  await prisma.workflowInventory.create({
    data: {
      organizationId: user.organizationId,
      department: text(formData, "department"),
      taskName: text(formData, "taskName"),
      campaignContext: text(formData, "campaignContext"),
      currentHours: numberValue(formData, "currentHours"),
      monthlyVolume: numberValue(formData, "monthlyVolume"),
      aiOpportunity: text(formData, "aiOpportunity"),
      riskNotes: text(formData, "riskNotes"),
      priority: text(formData, "priority"),
      createdById: user.id,
    },
  });
  refresh();
}

export async function updateWorkflow(formData: FormData) {
  const user = await requireUser();
  assertAdmin(user.role);

  await prisma.workflowInventory.update({
    where: { id: text(formData, "id"), organizationId: user.organizationId },
    data: {
      department: text(formData, "department"),
      taskName: text(formData, "taskName"),
      campaignContext: text(formData, "campaignContext"),
      currentHours: numberValue(formData, "currentHours"),
      monthlyVolume: numberValue(formData, "monthlyVolume"),
      aiOpportunity: text(formData, "aiOpportunity"),
      riskNotes: text(formData, "riskNotes"),
      priority: text(formData, "priority"),
    },
  });
  refresh();
}

export async function createRoadmapItem(formData: FormData) {
  const user = await requireUser();
  assertAdmin(user.role);

  await prisma.roadmapItem.create({
    data: {
      organizationId: user.organizationId,
      title: text(formData, "title"),
      phase: text(formData, "phase"),
      owner: text(formData, "owner"),
      dueDate: optionalDate(formData, "dueDate"),
      status: text(formData, "status") as RoadmapStatus,
      impact: text(formData, "impact"),
    },
  });
  refresh();
}

export async function updateRoadmapItem(formData: FormData) {
  const user = await requireUser();
  assertAdmin(user.role);

  await prisma.roadmapItem.update({
    where: { id: text(formData, "id"), organizationId: user.organizationId },
    data: {
      title: text(formData, "title"),
      phase: text(formData, "phase"),
      owner: text(formData, "owner"),
      dueDate: optionalDate(formData, "dueDate"),
      status: text(formData, "status") as RoadmapStatus,
      impact: text(formData, "impact"),
    },
  });
  refresh();
}

export async function createTool(formData: FormData) {
  const user = await requireUser();
  assertAdmin(user.role);

  const tool = await prisma.aiTool.create({
    data: {
      organizationId: user.organizationId,
      name: text(formData, "name"),
      vendor: text(formData, "vendor"),
      category: text(formData, "category"),
      approved: boolValue(formData, "approved"),
      useCases: text(formData, "useCases"),
      riskLevel: text(formData, "riskLevel") as RiskLevel,
      conditions: text(formData, "conditions"),
    },
  });
  await writeAuditLog({
    organizationId: user.organizationId,
    userId: user.id,
    action: "AI_TOOL_CREATED",
    resourceType: "ai_tool",
    resourceId: tool.id,
    detail: `${tool.name} をAIツール台帳に登録しました。`,
  });
  refresh();
}

export async function updateTool(formData: FormData) {
  const user = await requireUser();
  assertAdmin(user.role);

  const tool = await prisma.aiTool.update({
    where: { id: text(formData, "id"), organizationId: user.organizationId },
    data: {
      name: text(formData, "name"),
      vendor: text(formData, "vendor"),
      category: text(formData, "category"),
      approved: boolValue(formData, "approved"),
      useCases: text(formData, "useCases"),
      riskLevel: text(formData, "riskLevel") as RiskLevel,
      conditions: text(formData, "conditions"),
    },
  });
  await writeAuditLog({
    organizationId: user.organizationId,
    userId: user.id,
    action: "AI_TOOL_UPDATED",
    resourceType: "ai_tool",
    resourceId: tool.id,
    detail: `${tool.name} のAIツール台帳を更新しました。`,
  });
  refresh();
}

export async function createPolicyRule(formData: FormData) {
  const user = await requireUser();
  assertAdmin(user.role);

  const rule = await prisma.policyRule.create({
    data: {
      organizationId: user.organizationId,
      title: text(formData, "title"),
      category: text(formData, "category"),
      body: text(formData, "body"),
      severity: text(formData, "severity") as RiskLevel,
    },
  });
  await writeAuditLog({
    organizationId: user.organizationId,
    userId: user.id,
    action: "POLICY_RULE_CREATED",
    resourceType: "policy_rule",
    resourceId: rule.id,
    detail: `${rule.title} を社内AI利用ルールに登録しました。`,
  });
  refresh();
}

export async function updatePolicyRule(formData: FormData) {
  const user = await requireUser();
  assertAdmin(user.role);

  const rule = await prisma.policyRule.update({
    where: { id: text(formData, "id"), organizationId: user.organizationId },
    data: {
      title: text(formData, "title"),
      category: text(formData, "category"),
      body: text(formData, "body"),
      severity: text(formData, "severity") as RiskLevel,
    },
  });
  await writeAuditLog({
    organizationId: user.organizationId,
    userId: user.id,
    action: "POLICY_RULE_UPDATED",
    resourceType: "policy_rule",
    resourceId: rule.id,
    detail: `${rule.title} の社内AI利用ルールを更新しました。`,
  });
  refresh();
}

export async function createClient(formData: FormData) {
  const user = await requireUser();
  assertAdmin(user.role);

  await prisma.client.create({
    data: {
      organizationId: user.organizationId,
      name: text(formData, "name"),
      industry: text(formData, "industry"),
      notes: text(formData, "notes"),
    },
  });
  refresh();
}

export async function updateClient(formData: FormData) {
  const user = await requireUser();
  assertAdmin(user.role);

  await prisma.client.update({
    where: { id: text(formData, "id"), organizationId: user.organizationId },
    data: {
      name: text(formData, "name"),
      industry: text(formData, "industry"),
      notes: text(formData, "notes"),
    },
  });
  refresh();
}

export async function createProject(formData: FormData) {
  const user = await requireUser();
  assertAdmin(user.role);

  await prisma.project.create({
    data: {
      organizationId: user.organizationId,
      clientId: text(formData, "clientId"),
      name: text(formData, "name"),
      status: text(formData, "status"),
      confidentialInfo: text(formData, "confidentialInfo"),
      notes: text(formData, "notes"),
      startsOn: optionalDate(formData, "startsOn"),
      endsOn: optionalDate(formData, "endsOn"),
    },
  });
  refresh();
}

export async function updateProject(formData: FormData) {
  const user = await requireUser();
  assertAdmin(user.role);

  await prisma.project.update({
    where: { id: text(formData, "id"), organizationId: user.organizationId },
    data: {
      clientId: text(formData, "clientId"),
      name: text(formData, "name"),
      status: text(formData, "status"),
      confidentialInfo: text(formData, "confidentialInfo"),
      notes: text(formData, "notes"),
      startsOn: optionalDate(formData, "startsOn"),
      endsOn: optionalDate(formData, "endsOn"),
    },
  });
  refresh();
}

export async function createTemplate(formData: FormData) {
  const user = await requireUser();
  assertAdmin(user.role);

  await prisma.promptTemplate.create({
    data: {
      organizationId: user.organizationId,
      title: text(formData, "title"),
      workflow: text(formData, "workflow"),
      category: text(formData, "category"),
      body: text(formData, "body"),
      caution: text(formData, "caution"),
      owner: text(formData, "owner"),
    },
  });
  refresh();
}

export async function updateTemplate(formData: FormData) {
  const user = await requireUser();
  assertAdmin(user.role);

  await prisma.promptTemplate.update({
    where: { id: text(formData, "id"), organizationId: user.organizationId },
    data: {
      title: text(formData, "title"),
      workflow: text(formData, "workflow"),
      category: text(formData, "category"),
      body: text(formData, "body"),
      caution: text(formData, "caution"),
      owner: text(formData, "owner"),
    },
  });
  refresh();
}

export async function createTraining(formData: FormData) {
  const user = await requireUser();
  assertAdmin(user.role);
  const requiredFor = text(formData, "requiredFor");

  await prisma.trainingCourse.create({
    data: {
      organizationId: user.organizationId,
      title: text(formData, "title"),
      description: text(formData, "description"),
      requiredFor: requiredFor ? (requiredFor as Role) : null,
    },
  });
  refresh();
}

export async function updateTraining(formData: FormData) {
  const user = await requireUser();
  assertAdmin(user.role);
  const requiredFor = text(formData, "requiredFor");

  await prisma.trainingCourse.update({
    where: { id: text(formData, "id"), organizationId: user.organizationId },
    data: {
      title: text(formData, "title"),
      description: text(formData, "description"),
      requiredFor: requiredFor ? (requiredFor as Role) : null,
    },
  });
  refresh();
}

export async function updateTrainingCompletion(formData: FormData) {
  const user = await requireUser();
  const courseId = text(formData, "courseId");
  const targetUserId =
    user.role === "ADMIN" ? text(formData, "userId") || user.id : user.id;
  const status = text(formData, "status") as TrainingStatus;

  await prisma.trainingCompletion.upsert({
    where: {
      userId_courseId: {
        userId: targetUserId,
        courseId,
      },
    },
    create: {
      userId: targetUserId,
      courseId,
      status,
      completedAt: status === "COMPLETED" ? new Date() : null,
    },
    update: {
      status,
      completedAt: status === "COMPLETED" ? new Date() : null,
    },
  });
  refresh();
}

export async function createUsageRequest(formData: FormData) {
  const user = await requireUser();

  const request = await prisma.usageRequest.create({
    data: {
      organizationId: user.organizationId,
      applicantId: user.id,
      toolId: optionalId(formData, "toolId"),
      projectId: optionalId(formData, "projectId"),
      title: text(formData, "title"),
      purpose: text(formData, "purpose"),
      dataCategory: text(formData, "dataCategory"),
      clientCheck: boolValue(formData, "clientCheck"),
      legalCheck: boolValue(formData, "legalCheck"),
      copyrightCheck: boolValue(formData, "copyrightCheck"),
    },
  });
  await writeAuditLog({
    organizationId: user.organizationId,
    userId: user.id,
    action: "USAGE_REQUEST_CREATED",
    resourceType: "usage_request",
    resourceId: request.id,
    detail: `${request.title} のAI利用申請を作成しました。`,
  });
  refresh();
}

export async function reviewUsageRequest(formData: FormData) {
  const user = await requireUser();
  assertAdmin(user.role);
  const status = text(formData, "status") as RequestStatus;

  const request = await prisma.usageRequest.update({
    where: { id: text(formData, "id"), organizationId: user.organizationId },
    data: {
      status,
      reviewedById: user.id,
      rejectionReason: status === "REJECTED" ? text(formData, "rejectionReason") : null,
    },
  });
  await writeAuditLog({
    organizationId: user.organizationId,
    userId: user.id,
    action:
      status === "APPROVED"
        ? "USAGE_REQUEST_APPROVED"
        : status === "REJECTED"
          ? "USAGE_REQUEST_REJECTED"
          : "USAGE_REQUEST_REVIEW_UPDATED",
    resourceType: "usage_request",
    resourceId: request.id,
    detail: `${request.title} の申請ステータスを ${status} に更新しました。`,
  });
  refresh();
}

export async function createUsageLog(formData: FormData) {
  const user = await requireUser();
  const requestId = optionalId(formData, "requestId");
  const request = requestId
    ? await prisma.usageRequest.findUnique({
        where: { id: requestId },
        include: { project: true, tool: true },
      })
    : null;

  if (request) {
    if (request.organizationId !== user.organizationId || request.status !== "APPROVED") {
      throw new Error("承認済みのAI利用申請のみ利用ログに紐づけできます。");
    }
    if (user.role !== "ADMIN" && request.applicantId !== user.id) {
      throw new Error("自分の承認済み申請のみ利用ログに紐づけできます。");
    }
  }

  const log = await prisma.usageLog.create({
    data: {
      organizationId: user.organizationId,
      userId: user.id,
      requestId,
      toolId: optionalId(formData, "toolId") ?? request?.toolId ?? null,
      projectId: optionalId(formData, "projectId") ?? request?.projectId ?? null,
      templateId: optionalId(formData, "templateId"),
      workType: text(formData, "workType"),
      usagePurpose: text(formData, "usagePurpose") || request?.purpose || "",
      inputDataCategory: text(formData, "inputDataCategory") || request?.dataCategory || "",
      description: text(formData, "description"),
      outputDestination: text(formData, "outputDestination"),
      minutesSaved: numberValue(formData, "minutesSaved"),
      qualityScore: numberValue(formData, "qualityScore", 3),
      humanReviewed: boolValue(formData, "humanReviewed"),
      riskIncident: boolValue(formData, "riskIncident"),
      riskMemo: text(formData, "riskMemo"),
    },
  });
  await writeAuditLog({
    organizationId: user.organizationId,
    userId: user.id,
    action: "USAGE_LOG_CREATED",
    resourceType: "usage_log",
    resourceId: log.id,
    detail: `${log.workType} のAI利用ログを作成しました。`,
  });
  refresh();
}

export async function updateUsageLog(formData: FormData) {
  const user = await requireUser();
  const id = text(formData, "id");
  const existing = await prisma.usageLog.findUnique({ where: { id } });

  if (!existing || existing.organizationId !== user.organizationId) {
    throw new Error("対象の利用ログが見つかりません。");
  }
  if (user.role !== "ADMIN" && existing.userId !== user.id) {
    throw new Error("自分の利用ログのみ編集できます。");
  }

  await prisma.usageLog.update({
    where: { id },
    data: {
      requestId: optionalId(formData, "requestId"),
      toolId: optionalId(formData, "toolId"),
      projectId: optionalId(formData, "projectId"),
      templateId: optionalId(formData, "templateId"),
      workType: text(formData, "workType"),
      usagePurpose: text(formData, "usagePurpose"),
      inputDataCategory: text(formData, "inputDataCategory"),
      description: text(formData, "description"),
      outputDestination: text(formData, "outputDestination"),
      minutesSaved: numberValue(formData, "minutesSaved"),
      qualityScore: numberValue(formData, "qualityScore", 3),
      humanReviewed: boolValue(formData, "humanReviewed"),
      riskIncident: boolValue(formData, "riskIncident"),
      riskMemo: text(formData, "riskMemo"),
    },
  });
  await writeAuditLog({
    organizationId: user.organizationId,
    userId: user.id,
    action: "USAGE_LOG_UPDATED",
    resourceType: "usage_log",
    resourceId: id,
    detail: `${text(formData, "workType")} のAI利用ログを更新しました。`,
  });
  refresh();
}

export async function deleteEntity(kind: EntityKind, id: string) {
  const user = await requireUser();

  if (kind === "request") {
    const request = await prisma.usageRequest.findUnique({ where: { id } });
    if (!request || request.organizationId !== user.organizationId) {
      throw new Error("対象の申請が見つかりません。");
    }
    if (user.role !== "ADMIN" && request.applicantId !== user.id) {
      throw new Error("自分の申請のみ削除できます。");
    }
    await prisma.usageRequest.delete({ where: { id } });
    refresh();
    return;
  }

  if (kind === "log") {
    const log = await prisma.usageLog.findUnique({ where: { id } });
    if (!log || log.organizationId !== user.organizationId) {
      throw new Error("対象の利用ログが見つかりません。");
    }
    if (user.role !== "ADMIN" && log.userId !== user.id) {
      throw new Error("自分の利用ログのみ削除できます。");
    }
    await prisma.usageLog.delete({ where: { id } });
    refresh();
    return;
  }

  assertAdmin(user.role);

  switch (kind) {
    case "assessment":
      await prisma.assessment.delete({ where: { id, organizationId: user.organizationId } });
      break;
    case "workflow":
      await prisma.workflowInventory.delete({ where: { id, organizationId: user.organizationId } });
      break;
    case "roadmap":
      await prisma.roadmapItem.delete({ where: { id, organizationId: user.organizationId } });
      break;
    case "tool":
      {
        const tool = await prisma.aiTool.delete({ where: { id, organizationId: user.organizationId } });
        await writeAuditLog({
          organizationId: user.organizationId,
          userId: user.id,
          action: "AI_TOOL_DELETED",
          resourceType: "ai_tool",
          resourceId: id,
          detail: `${tool.name} をAIツール台帳から削除しました。`,
        });
      }
      break;
    case "policy":
      {
        const rule = await prisma.policyRule.delete({ where: { id, organizationId: user.organizationId } });
        await writeAuditLog({
          organizationId: user.organizationId,
          userId: user.id,
          action: "POLICY_RULE_DELETED",
          resourceType: "policy_rule",
          resourceId: id,
          detail: `${rule.title} を社内AI利用ルールから削除しました。`,
        });
      }
      break;
    case "client":
      await prisma.client.delete({ where: { id, organizationId: user.organizationId } });
      break;
    case "project":
      await prisma.project.delete({ where: { id, organizationId: user.organizationId } });
      break;
    case "template":
      await prisma.promptTemplate.delete({ where: { id, organizationId: user.organizationId } });
      break;
    case "training":
      await prisma.trainingCourse.delete({ where: { id, organizationId: user.organizationId } });
      break;
  }

  refresh();
}
