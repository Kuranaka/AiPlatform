import type { ReactNode } from "react";
import {
  AlertTriangle,
  ArrowRight,
  BarChart3,
  Bell,
  Bot,
  CalendarDays,
  CheckCircle2,
  ClipboardCheck,
  CreditCard,
  Download,
  FileText,
  GanttChartSquare,
  GraduationCap,
  History,
  KeyRound,
  Layers3,
  Library,
  ListChecks,
  LogOut,
  Plus,
  SearchCheck,
  Send,
  ShieldCheck,
  Sparkles,
  Trash2,
  Users,
} from "lucide-react";

import {
  createAssessment,
  createClient,
  createCreativeReview,
  createImplementationPackage,
  createImplementationTask,
  createMarketplaceAsset,
  createMonthlyReportSnapshot,
  createNotificationChannel,
  createPolicyRule,
  createProject,
  createRoadmapFromAssessment,
  createRoadmapItem,
  createSsoSetting,
  createTemplate,
  createTool,
  createTraining,
  createUsageLog,
  createUsageRequest,
  createWorkflow,
  deleteEntity,
  dispatchNotificationDeliveries,
  logout,
  installMarketplaceAsset,
  markNotificationRead,
  reviewUsageRequest,
  updateApiKey,
  updateNotificationChannel,
  updateOrganizationSettings,
  updateOrganizationSubscription,
  updateReportSnapshotStatus,
  updateCreativeReviewStatus,
  updateImplementationPackage,
  updateImplementationTask,
  updateMarketplaceAsset,
  updateClient,
  updatePolicyRule,
  updateProject,
  updateRoadmapItem,
  updateSsoSetting,
  updateTemplate,
  updateTool,
  updateTraining,
  updateTrainingCompletion,
  updateUsageLog,
  updateWorkflow,
} from "@/app/actions";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  canManageOrganization,
  canReviewSubmissions,
  canViewAuditLogs,
  canViewOrganizationReports,
  requireUser,
} from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

const inputClass =
  "h-10 w-full min-w-0 rounded-md border border-input bg-background px-3 text-sm shadow-sm outline-none transition-colors placeholder:text-muted-foreground/70 focus:border-primary focus:ring-2 focus:ring-ring disabled:cursor-not-allowed disabled:opacity-60";
const textAreaClass =
  "min-h-24 w-full min-w-0 rounded-md border border-input bg-background px-3 py-2 text-sm leading-6 shadow-sm outline-none transition-colors placeholder:text-muted-foreground/70 focus:border-primary focus:ring-2 focus:ring-ring disabled:cursor-not-allowed disabled:opacity-60";
const selectClass =
  "h-10 w-full min-w-0 rounded-md border border-input bg-background px-3 text-sm shadow-sm outline-none transition-colors focus:border-primary focus:ring-2 focus:ring-ring disabled:cursor-not-allowed disabled:opacity-60";

function Field({
  label,
  children,
  hint,
  optional = false,
}: {
  label: string;
  children: ReactNode;
  hint?: string;
  optional?: boolean;
}) {
  return (
    <label className="grid min-w-0 gap-1.5 text-sm font-medium">
      <span className="flex min-w-0 items-center gap-2">
        <span className="truncate">{label}</span>
        {optional ? (
          <span className="shrink-0 rounded-sm bg-muted px-1.5 py-0.5 text-[11px] font-normal text-muted-foreground">
            任意
          </span>
        ) : null}
      </span>
      {children}
      {hint ? <span className="text-xs font-normal leading-5 text-muted-foreground">{hint}</span> : null}
    </label>
  );
}

function TextInput({
  name,
  defaultValue,
  required = true,
  type = "text",
  min,
  max,
  step,
  placeholder,
}: {
  name: string;
  defaultValue?: string | number | null;
  required?: boolean;
  type?: string;
  min?: number;
  max?: number;
  step?: number;
  placeholder?: string;
}) {
  return (
    <input
      className={inputClass}
      defaultValue={defaultValue ?? ""}
      max={max}
      min={min}
      name={name}
      placeholder={placeholder}
      required={required}
      step={step}
      type={type}
    />
  );
}

function TextArea({
  name,
  defaultValue,
  required = true,
  placeholder,
}: {
  name: string;
  defaultValue?: string | null;
  required?: boolean;
  placeholder?: string;
}) {
  return (
    <textarea
      className={textAreaClass}
      defaultValue={defaultValue ?? ""}
      name={name}
      placeholder={placeholder}
      required={required}
    />
  );
}

function Select({
  name,
  defaultValue,
  children,
  required = true,
}: {
  name: string;
  defaultValue?: string | null;
  children: ReactNode;
  required?: boolean;
}) {
  return (
    <select className={selectClass} defaultValue={defaultValue ?? ""} name={name} required={required}>
      {children}
    </select>
  );
}

function Panel({
  id,
  title,
  description,
  icon,
  meta,
  children,
}: {
  id: string;
  title: string;
  description: string;
  icon: ReactNode;
  meta?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section id={id} className="scroll-mt-24 space-y-4 border-t py-8">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-sm font-semibold text-primary">
            {icon}
            {title}
          </div>
          <p className="max-w-3xl text-sm text-muted-foreground">{description}</p>
        </div>
        {meta ? <div className="shrink-0">{meta}</div> : null}
      </div>
      {children}
    </section>
  );
}

function DeleteButton({ kind, id }: { kind: Parameters<typeof deleteEntity>[0]; id: string }) {
  return (
    <form action={deleteEntity.bind(null, kind, id)}>
      <Button size="sm" variant="ghost" type="submit" title="削除">
        <Trash2 className="size-4" aria-hidden="true" />
      </Button>
    </form>
  );
}

function StatusBadge({ value }: { value: string }) {
  const variant =
    value === "APPROVED" || value === "DONE" || value === "COMPLETED"
      ? "default"
      : value === "REJECTED" || value === "HIGH"
        ? "destructive"
        : "secondary";
  const className =
    value === "MEDIUM"
      ? "border-yellow-300 bg-yellow-100 text-yellow-900 hover:bg-yellow-100"
      : value === "LOW"
        ? "border-blue-200 bg-blue-50 text-blue-800 hover:bg-blue-50"
        : "";
  const labelMap: Record<string, string> = {
    ADMIN: "admin",
    OWNER: "owner",
    MANAGER: "manager",
    REVIEWER: "reviewer",
    MEMBER: "member",
    VIEWER: "viewer",
    PENDING: "承認待ち",
    APPROVED: "承認済み",
    REJECTED: "却下",
    LOW: "低",
    MEDIUM: "中",
    HIGH: "高",
    PLANNED: "計画中",
    IN_PROGRESS: "進行中",
    DONE: "完了",
    NOT_STARTED: "未着手",
    COMPLETED: "完了",
  };

  return <Badge className={className} variant={variant}>{labelMap[value] ?? value}</Badge>;
}

function CreativeRiskBadge({ value }: { value: string }) {
  const labelMap: Record<string, string> = {
    high: "高リスク",
    medium: "中リスク",
    low: "低リスク",
  };
  const className =
    value === "high"
      ? "border-transparent bg-red-600 text-white"
      : value === "medium"
        ? "border-yellow-300 bg-yellow-100 text-yellow-900"
        : "border-blue-200 bg-blue-50 text-blue-800";

  return (
    <Badge className={className} variant="outline">
      {labelMap[value] ?? value}
    </Badge>
  );
}

function creativeContentTypeLabel(value: string) {
  const labelMap: Record<string, string> = {
    ad_copy: "広告文",
    lp: "LPテキスト",
    sns: "SNS投稿",
    video_script: "動画台本",
    banner_text: "バナー文言",
    other: "その他",
  };
  return labelMap[value] ?? value;
}

function creativeStatusLabel(value: string) {
  const labelMap: Record<string, string> = {
    draft: "下書き",
    reviewed: "確認済み",
    approved: "承認",
    rejected: "差し戻し",
  };
  return labelMap[value] ?? value;
}

function subscriptionStatusLabel(value: string) {
  const labelMap: Record<string, string> = {
    trialing: "トライアル",
    active: "有効",
    past_due: "支払い確認中",
    paused: "一時停止",
    canceled: "解約",
    unpaid: "未払い",
    incomplete: "未完了",
    incomplete_expired: "未完了期限切れ",
  };
  return labelMap[value] ?? value;
}

function paymentMethodLabel(value: string) {
  const labelMap: Record<string, string> = {
    stripe: "Stripe",
    manual_invoice: "請求書払い",
    bank_transfer: "銀行振込",
    other: "その他",
  };
  return labelMap[value] ?? value;
}

function subscriptionStatusClass(value: string) {
  if (value === "active") return "border-green-200 bg-green-50 text-green-800";
  if (value === "trialing") return "border-blue-200 bg-blue-50 text-blue-800";
  if (value === "past_due") return "border-yellow-300 bg-yellow-100 text-yellow-900";
  if (value === "unpaid" || value === "incomplete" || value === "incomplete_expired") return "border-yellow-300 bg-yellow-100 text-yellow-900";
  if (value === "paused" || value === "canceled") return "border-transparent bg-red-600 text-white";
  return "";
}

function billingEventStatusClass(value: string) {
  if (value === "processed") return "border-green-200 bg-green-50 text-green-800";
  if (value === "failed") return "border-transparent bg-red-600 text-white";
  if (value === "received") return "border-blue-200 bg-blue-50 text-blue-800";
  return "";
}

function notificationChannelTypeLabel(value: string) {
  const labelMap: Record<string, string> = {
    email: "メール",
    slack: "Slack",
    chatwork: "Chatwork",
    teams: "Teams",
    webhook: "Webhook",
  };
  return labelMap[value] ?? value;
}

function notificationDeliveryStatusLabel(value: string) {
  const labelMap: Record<string, string> = {
    queued: "送信待ち",
    sent: "送信済み",
    failed: "失敗",
    skipped: "スキップ",
  };
  return labelMap[value] ?? value;
}

function ssoProviderTypeLabel(value: string) {
  const labelMap: Record<string, string> = {
    oidc: "OIDC",
    saml: "SAML",
  };
  return labelMap[value] ?? value;
}

function apiKeyStatusLabel(value: string) {
  const labelMap: Record<string, string> = {
    active: "有効",
    disabled: "無効",
    expired: "期限切れ",
  };
  return labelMap[value] ?? value;
}

function reportSnapshotStatusLabel(value: string) {
  const labelMap: Record<string, string> = {
    published: "公開中",
    expired: "失効",
  };
  return labelMap[value] ?? value;
}

function implementationPackageStatusLabel(value: string) {
  const labelMap: Record<string, string> = {
    proposed: "提案中",
    in_progress: "進行中",
    completed: "完了",
  };
  return labelMap[value] ?? value;
}

function implementationTaskStatusLabel(value: string) {
  const labelMap: Record<string, string> = {
    todo: "未着手",
    in_progress: "進行中",
    done: "完了",
    blocked: "保留",
  };
  return labelMap[value] ?? value;
}

function implementationStatusClass(value: string) {
  if (value === "completed" || value === "done") return "border-green-200 bg-green-50 text-green-800";
  if (value === "in_progress") return "border-blue-200 bg-blue-50 text-blue-800";
  if (value === "blocked") return "border-yellow-300 bg-yellow-100 text-yellow-900";
  return "";
}

function marketplaceAssetTypeLabel(value: string) {
  const labelMap: Record<string, string> = {
    prompt_template: "プロンプト",
    policy_rule: "社内ルール",
    training_course: "研修",
    roadmap_item: "ロードマップ",
    checklist: "チェックリスト",
  };
  return labelMap[value] ?? value;
}

function marketplaceStatusLabel(value: string) {
  const labelMap: Record<string, string> = {
    draft: "下書き",
    published: "公開中",
    archived: "アーカイブ",
  };
  return labelMap[value] ?? value;
}

function marketplacePriceTierLabel(value: string) {
  const labelMap: Record<string, string> = {
    included: "標準",
    paid: "有料",
    enterprise: "個別",
  };
  return labelMap[value] ?? value;
}

function dateInput(value?: Date | null) {
  return value ? value.toISOString().slice(0, 10) : "";
}

function formatDate(value?: Date | null) {
  return value ? new Intl.DateTimeFormat("ja-JP").format(value) : "-";
}

function formatAuditData(value: unknown) {
  return JSON.stringify(value, null, 2);
}

function AuditDataDetails({ beforeData, afterData }: { beforeData: unknown; afterData: unknown }) {
  if (!beforeData && !afterData) {
    return <span className="text-muted-foreground">-</span>;
  }

  return (
    <details className="max-w-96 rounded-md border p-2">
      <summary className="cursor-pointer text-xs font-medium">変更データ</summary>
      <div className="mt-2 grid gap-2">
        {beforeData ? (
          <div>
            <p className="mb-1 text-xs font-medium text-muted-foreground">変更前</p>
            <pre className="max-h-40 overflow-auto rounded bg-muted p-2 text-xs">{formatAuditData(beforeData)}</pre>
          </div>
        ) : null}
        {afterData ? (
          <div>
            <p className="mb-1 text-xs font-medium text-muted-foreground">変更後</p>
            <pre className="max-h-40 overflow-auto rounded bg-muted p-2 text-xs">{formatAuditData(afterData)}</pre>
          </div>
        ) : null}
      </div>
    </details>
  );
}

function CsvLink({ href, label }: { href: string; label: string }) {
  return (
    <Button asChild size="sm" variant="outline">
      <a href={href}>
        <Download className="size-4" aria-hidden="true" />
        {label}
      </a>
    </Button>
  );
}

function ProgressBar({ value }: { value: number }) {
  return (
    <div className="h-2 overflow-hidden rounded-full bg-muted" aria-hidden="true">
      <div className="h-full rounded-full bg-primary" style={{ width: `${Math.max(0, Math.min(100, value))}%` }} />
    </div>
  );
}

function EmptyState({
  title,
  description,
  actionHref,
  actionLabel,
  className = "",
}: {
  title: string;
  description: string;
  actionHref?: string;
  actionLabel?: string;
  className?: string;
}) {
  return (
    <Card className={`rounded-md border-dashed bg-muted/20 ${className}`}>
      <CardContent className="flex flex-col gap-3 p-5 text-sm sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-1">
          <p className="font-medium">{title}</p>
          <p className="max-w-2xl text-muted-foreground">{description}</p>
        </div>
        {actionHref && actionLabel ? (
          <Button asChild size="sm" variant="outline">
            <a href={actionHref}>
              {actionLabel}
              <ArrowRight className="size-4" aria-hidden="true" />
            </a>
          </Button>
        ) : null}
      </CardContent>
    </Card>
  );
}

function percent(done: number, total: number) {
  return total > 0 ? Math.round((done / total) * 100) : 0;
}

function monthStart(value?: string) {
  if (value) {
    return new Date(`${value}T00:00:00`);
  }
  const now = new Date();
  return new Date(now.getFullYear(), now.getMonth(), 1);
}

function monthEnd(start: Date, value?: string) {
  if (value) {
    return new Date(`${value}T23:59:59.999`);
  }
  return new Date(start.getFullYear(), start.getMonth() + 1, 0, 23, 59, 59, 999);
}

function formatCurrency(value: number) {
  return new Intl.NumberFormat("ja-JP", {
    style: "currency",
    currency: "JPY",
    maximumFractionDigits: 0,
  }).format(value);
}

function formatNumber(value: number) {
  return new Intl.NumberFormat("ja-JP").format(value);
}

function formatSavedTime(minutes: number) {
  const hours = Math.round((minutes / 60) * 10) / 10;
  return `${hours}h (${formatNumber(minutes)}分)`;
}

function groupTotals<T>(
  rows: T[],
  keyFor: (row: T) => string,
  valueFor: (row: T) => number = () => 1,
) {
  return Array.from(
    rows.reduce((map, row) => {
      const key = keyFor(row);
      map.set(key, (map.get(key) ?? 0) + valueFor(row));
      return map;
    }, new Map<string, number>()),
  ).sort((a, b) => b[1] - a[1]);
}

function ReportToneBadge({ label, tone }: { label: string; tone: "good" | "watch" | "risk" | "neutral" }) {
  const className =
    tone === "risk"
      ? "border-transparent bg-red-600 text-white"
      : tone === "watch"
        ? "border-yellow-300 bg-yellow-100 text-yellow-900"
        : tone === "good"
          ? "border-green-200 bg-green-50 text-green-800"
          : "border-blue-200 bg-blue-50 text-blue-800";

  return (
    <Badge className={className} variant="outline">
      {label}
    </Badge>
  );
}

function BreakdownTable({
  title,
  description,
  rows,
  valueLabel,
  formatValue,
  emptyTitle,
  emptyDescription,
}: {
  title: string;
  description: string;
  rows: [string, number][];
  valueLabel: string;
  formatValue: (value: number) => string;
  emptyTitle: string;
  emptyDescription: string;
}) {
  const max = Math.max(...rows.map(([, value]) => value), 1);

  return (
    <Card className="min-w-0 rounded-md">
      <CardHeader>
        <CardTitle>{title}</CardTitle>
        <CardDescription>{description}</CardDescription>
      </CardHeader>
      <CardContent className="min-w-0">
        {rows.length > 0 ? (
          <div className="w-full min-w-0 overflow-x-auto">
            <table className="w-full min-w-[520px] text-left text-sm">
              <thead className="border-b text-muted-foreground">
                <tr>
                  <th className="py-2 pr-4 font-medium">項目</th>
                  <th className="py-2 pr-4 font-medium">{valueLabel}</th>
                  <th className="py-2 font-medium">構成比</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {rows.map(([label, value]) => (
                  <tr key={label}>
                    <td className="max-w-64 py-3 pr-4 font-medium">
                      <span className="line-clamp-2">{label}</span>
                    </td>
                    <td className="whitespace-nowrap py-3 pr-4">{formatValue(value)}</td>
                    <td className="min-w-36 py-3">
                      <ProgressBar value={Math.max(6, Math.min(100, (value / max) * 100))} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="rounded-md border border-dashed bg-muted/20 p-4 text-sm">
            <p className="font-medium">{emptyTitle}</p>
            <p className="mt-1 text-muted-foreground">{emptyDescription}</p>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

const diagnosisQuestions = [
  {
    id: "aiUsage",
    label: "社員は生成AIを業務利用していますか？",
    options: [["none", "未使用"], ["partial", "一部利用"], ["company", "全社的に利用"]],
  },
  {
    id: "policy",
    label: "社内AI利用ルールはありますか？",
    options: [["none", "ない"], ["draft", "暫定あり"], ["documented", "明文化済み"]],
  },
  {
    id: "clientDataPolicy",
    label: "クライアント情報をAIに入力しないルールはありますか？",
    options: [["none", "ない"], ["verbal", "口頭のみ"], ["documented", "明文化済み"]],
  },
  {
    id: "usageLogs",
    label: "AI利用ログを残していますか？",
    options: [["none", "ない"], ["partial", "一部のみ"], ["company", "全社で記録"]],
  },
  {
    id: "humanReview",
    label: "AI生成物を人間が確認していますか？",
    options: [["none", "していない"], ["partial", "一部"], ["always", "必ず確認"]],
  },
  {
    id: "adRiskReview",
    label: "広告表現リスクを確認していますか？",
    options: [["none", "していない"], ["owner", "担当者判断"], ["ruled", "ルール化済み"]],
  },
  {
    id: "training",
    label: "社員研修を実施していますか？",
    options: [["none", "未実施"], ["partial", "一部実施"], ["all", "全員実施"]],
  },
  {
    id: "templates",
    label: "業務別プロンプトテンプレートはありますか？",
    options: [["none", "ない"], ["personal", "個人ごと"], ["company", "会社で管理"]],
  },
  {
    id: "clientApproval",
    label: "クライアントごとのAI利用可否を確認していますか？",
    options: [["none", "していない"], ["partial", "一部"], ["each", "案件ごとに確認"]],
  },
  {
    id: "effectMeasurement",
    label: "AI導入効果を測定していますか？",
    options: [["none", "していない"], ["intuition", "感覚値"], ["logs", "ログで測定"]],
  },
  {
    id: "toolRegistry",
    label: "利用可能なAIツールを台帳管理していますか？",
    options: [["none", "していない"], ["partial", "一部のみ"], ["managed", "台帳管理済み"]],
  },
  {
    id: "approvalFlow",
    label: "AI利用前の申請・承認フローはありますか？",
    options: [["none", "ない"], ["highRisk", "高リスクのみ"], ["all", "全社で運用"]],
  },
] as const;

type DiagnosisAnswer = {
  questionId: string;
  value: string;
};

function toDiagnosisAnswers(value: unknown): DiagnosisAnswer[] {
  if (!Array.isArray(value)) {
    return [];
  }

  return value
    .map((item) => {
      if (!item || typeof item !== "object") {
        return null;
      }
      const candidate = item as Record<string, unknown>;
      const questionId = typeof candidate.questionId === "string" ? candidate.questionId : "";
      const answerValue = typeof candidate.value === "string" ? candidate.value : "";

      return questionId && answerValue ? { questionId, value: answerValue } : null;
    })
    .filter((item): item is DiagnosisAnswer => Boolean(item));
}

function hasAnswer(answers: DiagnosisAnswer[], questionId: string, values: string[]) {
  return answers.some((answer) => answer.questionId === questionId && values.includes(answer.value));
}

function buildDiagnosisRecommendations(value: unknown, adoptionScore: number) {
  const answers = toDiagnosisAnswers(value);
  const rules: string[] = [];
  const trainings: string[] = [];
  const templates: string[] = [];
  const roadmapItems: string[] = [];

  if (hasAnswer(answers, "policy", ["none", "draft"])) {
    rules.push("個人情報を生成AIに入力しない", "クライアント未公開情報を生成AIに入力しない", "AI生成物は人間が確認する");
    roadmapItems.push("AI利用ルールを明文化する");
  }
  if (hasAnswer(answers, "clientDataPolicy", ["none", "verbal"])) {
    rules.push("未公開キャンペーン情報、予算、KPI、タレント起用情報を入力禁止にする");
  }
  if (hasAnswer(answers, "training", ["none", "partial"])) {
    trainings.push("生成AI利用の基本ルール", "入力してはいけない情報", "広告制作でAIを使うときの注意点");
    roadmapItems.push("社員向け生成AI安全利用研修を実施する");
  }
  if (hasAnswer(answers, "usageLogs", ["none", "partial"])) {
    roadmapItems.push("AI利用ログ運用を開始する");
  }
  if (hasAnswer(answers, "clientApproval", ["none", "partial"])) {
    roadmapItems.push("案件ごとのAI利用可否確認フローを整備する");
  }
  if (hasAnswer(answers, "humanReview", ["none", "partial"])) {
    rules.push("クライアント提出前にAI生成物の人間レビューを必須化する");
    roadmapItems.push("AI生成物の人間レビューを必須化する");
  }
  if (hasAnswer(answers, "adRiskReview", ["none", "owner"])) {
    rules.push("薬機法・景表法・媒体審査リスクを提出前チェックに含める");
    trainings.push("薬機法・景表法・媒体審査リスクの確認");
    roadmapItems.push("薬機法・景表法・媒体審査リスクの確認フローを整備する");
  }
  if (hasAnswer(answers, "aiUsage", ["none", "partial"]) || adoptionScore <= 60) {
    templates.push("広告文案10本作成", "LP構成案作成", "SNS投稿案作成", "レポートコメント作成");
    roadmapItems.push("広告文案作成とレポートコメント作成でパイロット運用を開始する");
  }
  if (hasAnswer(answers, "templates", ["none", "personal"])) {
    templates.push("媒体別広告文案テンプレート", "LPファーストビュー改善テンプレート", "SNS投稿案テンプレート");
  }
  if (hasAnswer(answers, "effectMeasurement", ["none", "intuition"])) {
    roadmapItems.push("月次AI活用レポートを確認する");
  }

  return {
    rules: Array.from(new Set(rules.length > 0 ? rules : ["クライアント提出前の人間レビュー必須化"])),
    trainings: Array.from(new Set(trainings.length > 0 ? trainings : ["生成AI安全利用の定期研修"])),
    templates: Array.from(new Set(templates.length > 0 ? templates : ["広告文案改善テンプレート", "月次レポートコメントテンプレート"])),
    roadmapItems: Array.from(new Set(roadmapItems.length > 0 ? roadmapItems : ["業務別テンプレート整備と効果測定の強化"])),
  };
}

export default async function Home({
  searchParams,
}: {
  searchParams?: Promise<{
    from?: string;
    to?: string;
    hourlyRate?: string;
    requestId?: string;
    billingError?: string;
  }>;
}) {
  const params = (await searchParams) ?? {};
  const user = await requireUser();
  const isAdmin = canManageOrganization(user.role);
  const canReview = canReviewSubmissions(user.role);
  const canViewReports = canViewOrganizationReports(user.role);
  const canViewAudit = canViewAuditLogs(user.role);
  const canViewOrganizationActivity = canReview || canViewReports;
  const orgWhere = { organizationId: user.organizationId };

  const [
    users,
    assessments,
    workflows,
    roadmap,
    tools,
    policies,
    clients,
    projects,
    templates,
    trainings,
    requests,
    logs,
    creativeReviews,
    auditLogs,
    notifications,
    billingPlans,
    subscription,
    billingEvents,
    notificationChannels,
    notificationDeliveries,
    ssoSettings,
    apiKeys,
    implementationPackages,
    marketplaceAssets,
    reportSnapshots,
  ] = await Promise.all([
    prisma.user.findMany({ where: orgWhere, orderBy: { createdAt: "asc" } }),
    prisma.assessment.findMany({ where: orgWhere, orderBy: { createdAt: "desc" } }),
    prisma.workflowInventory.findMany({ where: orgWhere, orderBy: { createdAt: "desc" } }),
    prisma.roadmapItem.findMany({ where: orgWhere, orderBy: { dueDate: "asc" } }),
    prisma.aiTool.findMany({ where: orgWhere, orderBy: { name: "asc" } }),
    prisma.policyRule.findMany({ where: orgWhere, orderBy: { severity: "desc" } }),
    prisma.client.findMany({ where: orgWhere, include: { projects: true }, orderBy: { name: "asc" } }),
    prisma.project.findMany({ where: orgWhere, include: { client: true }, orderBy: { createdAt: "desc" } }),
    prisma.promptTemplate.findMany({ where: orgWhere, orderBy: { workflow: "asc" } }),
    prisma.trainingCourse.findMany({
      where: orgWhere,
      include: { completions: { include: { user: true } } },
      orderBy: { createdAt: "desc" },
    }),
    prisma.usageRequest.findMany({
      where: canViewOrganizationActivity ? orgWhere : { ...orgWhere, applicantId: user.id },
      include: { applicant: true, reviewedBy: true, tool: true, project: { include: { client: true } } },
      orderBy: { createdAt: "desc" },
    }),
    prisma.usageLog.findMany({
      where: canViewOrganizationActivity ? orgWhere : { ...orgWhere, userId: user.id },
      include: { user: true, tool: true, project: { include: { client: true } }, template: true, request: true },
      orderBy: { createdAt: "desc" },
    }),
    prisma.creativeReview.findMany({
      where: canViewOrganizationActivity ? orgWhere : { ...orgWhere, userId: user.id },
      include: {
        user: true,
        reviewer: true,
        client: true,
        project: true,
        findings: { orderBy: { createdAt: "asc" } },
      },
      orderBy: { createdAt: "desc" },
    }),
    canViewAudit
      ? prisma.auditLog.findMany({
          where: orgWhere,
          include: { user: true },
          orderBy: { createdAt: "desc" },
          take: 80,
        })
      : Promise.resolve([]),
    prisma.notification.findMany({
      where: { organizationId: user.organizationId, userId: user.id },
      orderBy: { createdAt: "desc" },
      take: 20,
    }),
    prisma.billingPlan.findMany({
      where: { isActive: true },
      orderBy: { monthlyPrice: "asc" },
    }),
    prisma.organizationSubscription.findUnique({
      where: { organizationId: user.organizationId },
      include: { billingPlan: true },
    }),
    prisma.billingEvent.findMany({
      where: orgWhere,
      orderBy: { createdAt: "desc" },
      take: 12,
    }),
    prisma.notificationChannel.findMany({
      where: orgWhere,
      orderBy: [{ enabled: "desc" }, { channelType: "asc" }],
    }),
    prisma.notificationDelivery.findMany({
      where: orgWhere,
      include: { notificationChannel: true, notification: true },
      orderBy: { createdAt: "desc" },
      take: 30,
    }),
    prisma.ssoSetting.findMany({
      where: orgWhere,
      orderBy: [{ enabled: "desc" }, { providerType: "asc" }],
    }),
    prisma.apiKey.findMany({
      where: orgWhere,
      include: { createdBy: true },
      orderBy: { createdAt: "desc" },
    }),
    prisma.implementationPackage.findMany({
      where: orgWhere,
      include: {
        tasks: {
          include: { assignee: true },
          orderBy: [{ dueDate: "asc" }, { createdAt: "asc" }],
        },
      },
      orderBy: [{ status: "asc" }, { startDate: "desc" }],
    }),
    prisma.marketplaceAsset.findMany({
      where: orgWhere,
      include: { createdBy: true },
      orderBy: [{ status: "asc" }, { assetType: "asc" }, { createdAt: "desc" }],
    }),
    prisma.reportSnapshot.findMany({
      where: orgWhere,
      include: { createdBy: true },
      orderBy: { createdAt: "desc" },
      take: 12,
    }),
  ]);

  const totalMinutesSaved = logs.reduce((sum, log) => sum + log.minutesSaved, 0);
  const totalHoursSaved = Math.round((totalMinutesSaved / 60) * 10) / 10;
  const subscriptionSeatLimit = subscription?.seatLimit ?? users.length;
  const subscriptionSeatUsage = percent(users.length, Math.max(subscriptionSeatLimit, 1));
  const subscriptionSeatOver = users.length > subscriptionSeatLimit;
  const averageQuality =
    logs.length > 0
      ? Math.round((logs.reduce((sum, log) => sum + log.qualityScore, 0) / logs.length) * 10) / 10
      : 0;
  const pendingRequests = requests.filter((request) => request.status === "PENDING").length;
  const unreadNotifications = notifications.filter((notification) => notification.status === "unread").length;
  const approvedRequests = requests.filter((request) => request.status === "APPROVED");
  const trainingTargetCount = trainings.reduce(
    (sum, training) =>
      sum + users.filter((targetUser) => !training.requiredFor || training.requiredFor === targetUser.role).length,
    0,
  );
  const completedTrainings = trainings.reduce(
    (sum, training) =>
      sum +
      training.completions.filter(
        (completion) =>
          completion.status === "COMPLETED" &&
          users.some(
            (targetUser) =>
              targetUser.id === completion.userId &&
              (!training.requiredFor || training.requiredFor === targetUser.role),
          ),
      ).length,
    0,
  );
  const trainingRate = percent(completedTrainings, trainingTargetCount);
  const loggableRequests = approvedRequests.filter(
    (request) => canViewOrganizationActivity || request.applicantId === user.id,
  );
  const savedByWorkType = Array.from(
    logs.reduce((map, log) => {
      map.set(log.workType, (map.get(log.workType) ?? 0) + log.minutesSaved);
      return map;
    }, new Map<string, number>()),
  ).sort((a, b) => b[1] - a[1]);
  const selectedRequest = loggableRequests.find((request) => request.id === params.requestId);
  const setupItems = [
    { label: "AI活用診断を実施", done: assessments.length > 0, href: "#diagnosis", action: "確認する" },
    { label: "AIツールを登録", done: tools.length > 0, href: "#tools", action: "設定する" },
    { label: "社内AI利用ルールを登録", done: policies.length > 0, href: "#rules", action: "設定する" },
    { label: "クライアントを登録", done: clients.length > 0, href: "#clients", action: "設定する" },
    { label: "案件を登録", done: projects.length > 0, href: "#clients", action: "設定する" },
    { label: "業務棚卸しを登録", done: workflows.length > 0, href: "#workflows", action: "設定する" },
    { label: "研修を公開", done: trainings.length > 0, href: "#training", action: "確認する" },
    { label: "プロンプトテンプレートを登録", done: templates.length > 0, href: "#templates", action: "設定する" },
    { label: "AI利用申請を作成", done: requests.length > 0, href: "#requests", action: "確認する" },
    { label: "AI利用ログを登録", done: logs.length > 0, href: "#logs", action: "確認する" },
  ];
  const setupDone = setupItems.filter((item) => item.done).length;
  const setupProgress = percent(setupDone, setupItems.length);
  const latestAssessment = assessments[0];
  const maturityScore =
    latestAssessment
      ? latestAssessment.adoptionScore || latestAssessment.score
      : 0;
  const highRiskToolCount = tools.filter((tool) => tool.riskLevel === "HIGH").length;
  const highRiskPolicyCount = policies.filter((policy) => policy.severity === "HIGH").length;
  const uncheckedRequestCount = requests.filter(
    (request) => !request.clientCheck || !request.legalCheck || !request.copyrightCheck,
  ).length;
  const riskScore = latestAssessment
    ? latestAssessment.riskScore
    : Math.min(
        100,
        Math.round(highRiskToolCount * 18 + highRiskPolicyCount * 10 + uncheckedRequestCount * 12 + logs.filter((log) => log.riskIncident).length * 20),
      );
  const overallJudgement =
    latestAssessment?.judgement ||
    (maturityScore >= 75 && riskScore <= 35
      ? "拡大運用フェーズ"
      : maturityScore >= 55 && riskScore <= 60
        ? "標準化フェーズ"
        : "初期整備フェーズ");
  const diagnosisComment =
    latestAssessment?.recommendation ||
    (maturityScore < 55
      ? "まずはAI利用ルールと社員研修から始めることを推奨します。"
      : riskScore > 60
        ? "クライアント情報・個人情報の入力禁止ルールと利用申請フローの整備を優先してください。"
        : maturityScore >= 75 && riskScore <= 35
          ? "業務別テンプレート整備と効果測定の強化を進める段階です。"
          : "ルール、申請、ログを月次で振り返りながら定着を進める段階です。");
  const currentIssues = latestAssessment?.issues
    ? latestAssessment.issues.split("\n").filter(Boolean)
    : [
        policies.length === 0 ? "社内AI利用ルールが未整備です。" : null,
        trainings.length === 0 || trainingRate < 80 ? "研修完了率を引き上げる余地があります。" : null,
        uncheckedRequestCount > 0 ? "確認項目が未完了の利用申請があります。" : null,
        logs.length === 0 ? "効果測定に使う利用ログが不足しています。" : null,
      ].filter(Boolean);
  const priorityActions = latestAssessment?.priorityActions
    ? latestAssessment.priorityActions.split("\n").filter(Boolean)
    : [
        "未公開キャンペーン情報・個人情報の入力禁止ルールを再周知",
        "承認済み申請から利用ログを作成し、削減時間を毎月集計",
        "広告文案、LP、SNS、媒体審査のテンプレートを部署別に拡充",
      ];
  const reportStart = monthStart(params.from);
  const reportEnd = monthEnd(reportStart, params.to);
  const parsedHourlyRate = Number(params.hourlyRate ?? 3000);
  const hourlyRate = Number.isFinite(parsedHourlyRate) && parsedHourlyRate >= 0 ? parsedHourlyRate : 3000;
  const inPeriod = (date: Date) => date >= reportStart && date <= reportEnd;
  const monthlyLogs = logs.filter((log) => inPeriod(log.createdAt));
  const monthlyRequests = requests.filter((request) => inPeriod(request.createdAt));
  const monthlyCreativeReviews = creativeReviews.filter((review) => inPeriod(review.createdAt));
  const monthlyMinutesSaved = monthlyLogs.reduce((sum, log) => sum + log.minutesSaved, 0);
  const monthlyHoursSaved = Math.round((monthlyMinutesSaved / 60) * 10) / 10;
  const estimatedCostSaved = monthlyHoursSaved * hourlyRate;
  const monthlyQuality =
    monthlyLogs.length > 0
      ? Math.round((monthlyLogs.reduce((sum, log) => sum + log.qualityScore, 0) / monthlyLogs.length) * 10) / 10
      : 0;
  const monthlyUsers = new Set(monthlyLogs.map((log) => log.userId)).size;
  const monthlyHighRiskLogs = monthlyLogs.filter(
    (log) => log.riskIncident || log.tool?.riskLevel === "HIGH",
  ).length;
  const monthlyUnreviewedLogs = monthlyLogs.filter((log) => !log.humanReviewed).length;
  const monthlyApprovedRequests = monthlyRequests.filter((request) => request.status === "APPROVED").length;
  const monthlyRejectedRequests = monthlyRequests.filter((request) => request.status === "REJECTED").length;
  const monthlyUncheckedRequests = monthlyRequests.filter(
    (request) => !request.clientCheck || !request.legalCheck || !request.copyrightCheck,
  ).length;
  const monthlyHighRiskCreativeReviews = monthlyCreativeReviews.filter(
    (review) => review.overallRiskLevel === "high",
  ).length;
  const monthlyCreativeHumanReviewRecommended = monthlyCreativeReviews.filter((review) =>
    review.findings.some((finding) => finding.requiresHumanReview || finding.severity === "high"),
  ).length;
  const monthlyUnreviewedCreativeReviews = monthlyCreativeReviews.filter((review) => !review.humanReviewed).length;
  const monthlyWorkTypeTotals = groupTotals(monthlyLogs, (log) => log.workType, (log) => log.minutesSaved);
  const monthlyToolTotals = groupTotals(monthlyLogs, (log) => log.tool?.name ?? "ツール未選択");
  const monthlyTemplateTotals = groupTotals(monthlyLogs, (log) => log.template?.title ?? "テンプレート未選択");
  const monthlyClientTotals = groupTotals(monthlyLogs, (log) => log.project?.client.name ?? "クライアント未選択");
  const topWorkType = monthlyWorkTypeTotals[0];
  const monthlyRiskSummary = [
    {
      label: "高リスク利用",
      value: monthlyHighRiskLogs,
      note: "リスク事象あり、または高リスクAIツールの利用ログ",
      tone: monthlyHighRiskLogs > 0 ? "risk" : "good",
    },
    {
      label: "人間レビュー未実施",
      value: monthlyUnreviewedLogs,
      note: "クライアント提出前確認が未記録の利用ログ",
      tone: monthlyUnreviewedLogs > 0 ? "watch" : "good",
    },
    {
      label: "申請チェック未完了",
      value: monthlyUncheckedRequests,
      note: "クライアント確認、法務/媒体審査、権利確認のいずれかが未チェック",
      tone: monthlyUncheckedRequests > 0 ? "watch" : "good",
    },
    {
      label: "高リスク広告表現チェック",
      value: monthlyHighRiskCreativeReviews,
      note: "法的判断ではなく、確認を推奨する高リスク候補",
      tone: monthlyHighRiskCreativeReviews > 0 ? "risk" : "good",
    },
    {
      label: "人間レビュー推奨の広告表現",
      value: monthlyCreativeHumanReviewRecommended,
      note: "検出結果で人間レビューが推奨された広告表現チェック",
      tone: monthlyCreativeHumanReviewRecommended > 0 ? "watch" : "good",
    },
    {
      label: "広告表現チェック未レビュー",
      value: monthlyUnreviewedCreativeReviews,
      note: "adminレビューが未記録の広告表現チェック",
      tone: monthlyUnreviewedCreativeReviews > 0 ? "watch" : "good",
    },
  ] as const;
  const monthlyKpis = [
    { label: "AI利用件数", value: `${monthlyLogs.length}件`, tone: "neutral" },
    { label: "利用ユーザー数", value: `${monthlyUsers}人`, tone: "neutral" },
    { label: "承認申請件数", value: `${monthlyRequests.length}件`, tone: "neutral" },
    { label: "承認件数", value: `${monthlyApprovedRequests}件`, tone: "good" },
    { label: "却下件数", value: `${monthlyRejectedRequests}件`, tone: monthlyRejectedRequests > 0 ? "watch" : "neutral" },
    { label: "総削減時間", value: `${monthlyHoursSaved}h`, tone: "good" },
    { label: "推定削減コスト", value: formatCurrency(estimatedCostSaved), tone: "good" },
    { label: "平均品質スコア", value: `${monthlyQuality}/5`, tone: monthlyQuality >= 4 ? "good" : "neutral" },
    { label: "高リスク利用件数", value: `${monthlyHighRiskLogs}件`, tone: monthlyHighRiskLogs > 0 ? "risk" : "good" },
    { label: "人間レビュー未実施件数", value: `${monthlyUnreviewedLogs}件`, tone: monthlyUnreviewedLogs > 0 ? "watch" : "good" },
    { label: "広告表現チェック件数", value: `${monthlyCreativeReviews.length}件`, tone: "neutral" },
    { label: "高リスク広告表現チェック件数", value: `${monthlyHighRiskCreativeReviews}件`, tone: monthlyHighRiskCreativeReviews > 0 ? "risk" : "good" },
    { label: "研修完了率", value: `${trainingRate}%`, tone: trainingRate >= 80 ? "good" : "watch" },
  ] as const;
  const monthlyImprovementSuggestions = [
    monthlyUnreviewedLogs > 0 ? "人間レビュー未実施ログが多い場合は、AI生成物の人間レビュー運用を徹底してください。" : null,
    monthlyHighRiskLogs > 0 ? "高リスク利用が多い場合は、入力データ種別とクライアント情報の取り扱いルールを見直してください。" : null,
    trainingRate < 80 ? "研修完了率が低い場合は、必須研修の受講を促してください。" : null,
    topWorkType && topWorkType[1] >= 60
      ? `${topWorkType[0]}の削減時間が大きいため、この業務のプロンプトテンプレートを標準化してください。`
      : null,
    monthlyLogs.length < 5 ? "利用ログが少ない場合は、承認済み申請から利用ログを作成する運用を促してください。" : null,
    monthlyHighRiskCreativeReviews > 0
      ? "高リスク候補の広告表現チェックは、薬機法・景表法・媒体審査・クライアント確認の観点で専門担当者の確認を推奨します。"
      : null,
  ].filter(Boolean);
  const visibleImprovementSuggestions =
    monthlyImprovementSuggestions.length > 0
      ? monthlyImprovementSuggestions
      : ["今月は大きなリスク偏りは見られません。削減時間が伸びている業務のテンプレート標準化と、ログ記録の継続を進めてください。"];
  const latestDiagnosisRecommendations = buildDiagnosisRecommendations(
    latestAssessment?.answers,
    maturityScore,
  );

  return (
    <main className="min-h-screen bg-background text-foreground">
      <header className="sticky top-0 z-10 border-b bg-background/95 backdrop-blur">
        <div className="mx-auto flex max-w-7xl flex-col gap-4 px-4 py-4 sm:px-6 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex items-center gap-3">
            <div className="flex size-10 items-center justify-center rounded-md bg-primary text-primary-foreground">
              <Bot className="size-5" aria-hidden="true" />
            </div>
            <div>
              <p className="text-sm text-muted-foreground">{user.organization.name}</p>
              <h1 className="text-xl font-semibold">AI Enablement Cloud</h1>
            </div>
          </div>
          <nav className="flex flex-wrap items-center gap-2 text-sm" aria-label="主要セクション">
            {[
              { href: "#dashboard", label: "効果測定" },
              { href: "#notifications", label: unreadNotifications > 0 ? `通知 ${unreadNotifications}` : "通知" },
              { href: "#notification-channels", label: "外部通知", requiresManage: true },
              { href: "#security-integrations", label: "SSO/API", requiresManage: true },
              { href: "#organization-settings", label: "組織設定", requiresManage: true },
              { href: "#implementation-packages", label: "導入支援", requiresManage: true },
              { href: "#setup", label: "セットアップ", requiresManage: true },
              { href: "#billing", label: "契約", requiresManage: true },
              { href: "#diagnosis-report", label: "診断レポート" },
              { href: "#monthly-report", label: "月次レポート", requiresReports: true },
              { href: "#creative-reviews", label: "広告表現チェック" },
              { href: "#requests", label: "申請承認" },
              { href: "#logs", label: "利用ログ" },
              { href: "#audit", label: "監査ログ", requiresAudit: true },
              { href: "#rules", label: "ルール" },
              { href: "#marketplace", label: "資産", requiresManage: true },
              { href: "#templates", label: "テンプレ" },
              { href: "#training", label: "研修" },
            ].filter((item) =>
              (!item.requiresManage || isAdmin) &&
              (!item.requiresReports || canViewReports) &&
              (!item.requiresAudit || canViewAudit)
            ).map((item) => (
              <a className="rounded-md px-2 py-1 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring" href={item.href} key={item.href}>
                {item.label}
              </a>
            ))}
          </nav>
          <div className="flex items-center gap-2">
            <Badge variant="secondary">{user.name}</Badge>
            <StatusBadge value={user.role} />
            <form action={logout}>
              <Button size="sm" variant="outline" type="submit" title="ログアウト">
                <LogOut className="size-4" aria-hidden="true" />
              </Button>
            </form>
          </div>
        </div>
      </header>

      <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6">
        <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4" id="dashboard">
          {[
            ["削減時間", `${totalHoursSaved}h`, `${totalMinutesSaved}分を利用ログから集計`, BarChart3],
            ["承認待ち", `${pendingRequests}件`, "admin が承認/却下できます", ClipboardCheck],
            ["平均品質", `${averageQuality}/5`, "利用者の自己評価平均", Sparkles],
            ["研修完了率", `${trainingRate}%`, "全ユーザー x 研修数で算出", GraduationCap],
          ].map(([label, value, note, Icon]) => (
            <Card className="rounded-md" key={String(label)}>
              <CardContent className="p-4">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-sm text-muted-foreground">{String(label)}</p>
                    <p className="mt-1 text-2xl font-semibold">{String(value)}</p>
                    <p className="mt-1 text-xs text-muted-foreground">{String(note)}</p>
                  </div>
                  <Icon className="size-5 text-primary" aria-hidden="true" />
                </div>
              </CardContent>
            </Card>
          ))}
        </section>

        <Panel
          id="notifications"
          title="通知"
          description="AI利用申請の作成、承認結果、広告表現チェックの人間レビュー推奨など、自分が対応すべき更新を確認します。"
          icon={<Bell className="size-4" aria-hidden="true" />}
          meta={unreadNotifications > 0 ? <Badge variant="secondary">未読 {unreadNotifications}件</Badge> : null}
        >
          <div className="grid gap-3">
            {notifications.map((notification) => (
              <Card
                className={`rounded-md ${notification.status === "unread" ? "border-primary/50 bg-primary/5" : ""}`}
                key={notification.id}
              >
                <CardContent className="flex flex-col gap-3 p-4 sm:flex-row sm:items-start sm:justify-between">
                  <div className="min-w-0 space-y-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge variant={notification.status === "unread" ? "default" : "secondary"}>
                        {notification.status === "unread" ? "未読" : "既読"}
                      </Badge>
                      <span className="text-xs text-muted-foreground">{formatDate(notification.createdAt)}</span>
                    </div>
                    <div>
                      <p className="font-medium">{notification.title}</p>
                      <p className="mt-1 text-sm text-muted-foreground">{notification.body}</p>
                    </div>
                  </div>
                  <div className="flex shrink-0 flex-wrap gap-2">
                    {notification.actionHref ? (
                      <Button asChild size="sm" variant="outline">
                        <a href={notification.actionHref}>
                          確認する
                          <ArrowRight className="size-4" aria-hidden="true" />
                        </a>
                      </Button>
                    ) : null}
                    {notification.status === "unread" ? (
                      <form action={markNotificationRead}>
                        <input type="hidden" name="id" value={notification.id} />
                        <Button size="sm" type="submit" variant="ghost">
                          既読にする
                        </Button>
                      </form>
                    ) : null}
                  </div>
                </CardContent>
              </Card>
            ))}
            {notifications.length === 0 ? (
              <EmptyState
                title="通知はまだありません"
                description="AI利用申請や広告表現チェックで確認が必要な更新があると、ここに表示されます。"
              />
            ) : null}
          </div>
        </Panel>

        {isAdmin ? (
          <Panel
            id="notification-channels"
            title="外部通知設定"
            description="メール、Slack、Chatwork、Teamsなどの通知先と送信予定ログを管理します。メールはSMTP環境変数、Webhook系はsecretRefの環境変数URLへ送信できます。"
            icon={<Send className="size-4" aria-hidden="true" />}
          >
            <div className="grid gap-3 xl:grid-cols-[1fr_1.2fr]">
              <Card className="rounded-md">
                <CardHeader>
                  <CardTitle>通知チャネルを追加</CardTitle>
                  <CardDescription>
                    Webhook URLやAPIトークンはDBへ直接保存せず、環境変数名などをsecretRefに登録します。
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  <form action={createNotificationChannel} className="grid gap-3 md:grid-cols-2">
                    <Field label="チャネル名"><TextInput name="name" defaultValue="Slack AI運用チャンネル" /></Field>
                    <Field label="種別">
                      <Select name="channelType" defaultValue="slack">
                        <option value="email">メール</option>
                        <option value="slack">Slack</option>
                        <option value="chatwork">Chatwork</option>
                        <option value="teams">Teams</option>
                        <option value="webhook">Webhook</option>
                      </Select>
                    </Field>
                    <Field label="送信先"><TextInput name="target" defaultValue="#ai-governance" /></Field>
                    <Field label="secretRef" optional hint="Webhook系は必須。環境変数名のみ">
                      <TextInput name="secretRef" required={false} defaultValue="SLACK_AI_GOVERNANCE_WEBHOOK" />
                    </Field>
                    <Field label="対象イベント" hint="all またはカンマ区切り。例: usage_log_high_risk_created,monthly_report_created">
                      <TextInput name="eventTypes" defaultValue="all" />
                    </Field>
                    <label className="flex items-center gap-2 pt-6 text-sm font-medium">
                      <input name="enabled" type="checkbox" />
                      有効化する
                    </label>
                    <Field label="メモ" optional>
                      <TextArea name="notes" required={false} defaultValue="メールはSMTP環境変数で送信します。Webhook URLやSMTPパスワードは環境変数に置き、必要に応じてsecretRefで参照します。" />
                    </Field>
                    <Button className="md:col-span-2" type="submit">
                      <Plus className="size-4" />
                      チャネルを追加
                    </Button>
                  </form>
                </CardContent>
              </Card>

              <Card className="rounded-md">
                <CardHeader>
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                    <div>
                      <CardTitle>送信予定ログ</CardTitle>
                      <CardDescription>
                        有効なチャネルに対して作成された最新30件の送信キューです。Webhook系はsecretRefの環境変数URLへ送信できます。
                      </CardDescription>
                    </div>
                    <form action={dispatchNotificationDeliveries} className="flex shrink-0 gap-2">
                      <input type="hidden" name="limit" value="20" />
                      <Button size="sm" type="submit" variant="outline">
                        キューを処理
                      </Button>
                    </form>
                  </div>
                </CardHeader>
                <CardContent className="overflow-x-auto">
                  <table className="w-full min-w-[840px] text-left text-sm">
                    <thead className="border-b text-muted-foreground">
                      <tr>
                        <th className="py-2 pr-4 font-medium">日時</th>
                        <th className="py-2 pr-4 font-medium">チャネル</th>
                        <th className="py-2 pr-4 font-medium">種別</th>
                        <th className="py-2 pr-4 font-medium">ステータス</th>
                        <th className="py-2 pr-4 font-medium">通知</th>
                        <th className="py-2 pr-4 font-medium">結果</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y">
                      {notificationDeliveries.map((delivery) => (
                        <tr key={delivery.id}>
                          <td className="whitespace-nowrap py-2 pr-4">{formatDate(delivery.createdAt)}</td>
                          <td className="py-2 pr-4">{delivery.notificationChannel.name}</td>
                          <td className="whitespace-nowrap py-2 pr-4">{notificationChannelTypeLabel(delivery.channelType)}</td>
                          <td className="whitespace-nowrap py-2 pr-4">{notificationDeliveryStatusLabel(delivery.status)}</td>
                          <td className="py-2 pr-4">{delivery.notification?.title ?? "-"}</td>
                          <td className="py-2 pr-4 text-xs text-muted-foreground">
                            {delivery.deliveredAt ? `送信: ${formatDate(delivery.deliveredAt)}` : delivery.errorMessage ?? "-"}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  {notificationDeliveries.length === 0 ? (
                    <p className="py-4 text-sm text-muted-foreground">
                      外部通知の送信予定ログはまだありません。有効なチャネルがある状態で通知が作成されると記録されます。
                    </p>
                  ) : null}
                </CardContent>
              </Card>
            </div>

            <div className="grid gap-3 md:grid-cols-2">
              {notificationChannels.map((channel) => (
                <Card className="rounded-md" key={channel.id}>
                  <CardHeader>
                    <div className="flex items-start justify-between gap-2">
                      <div className="space-y-2">
                        <div className="flex flex-wrap gap-2">
                          <Badge variant={channel.enabled ? "default" : "secondary"}>
                            {channel.enabled ? "有効" : "無効"}
                          </Badge>
                          <Badge variant="outline">{notificationChannelTypeLabel(channel.channelType)}</Badge>
                        </div>
                        <CardTitle className="text-base">{channel.name}</CardTitle>
                        <CardDescription>{channel.target}</CardDescription>
                      </div>
                      <DeleteButton kind="notification_channel" id={channel.id} />
                    </div>
                  </CardHeader>
                  <CardContent className="space-y-3 text-sm">
                    <p className="rounded-md bg-muted p-2 text-xs">対象イベント: {channel.eventTypes}</p>
                    <p className="text-muted-foreground">secretRef: {channel.secretRef ?? "未設定"}</p>
                    <p>{channel.notes || "メモはありません。"}</p>
                    <details className="rounded-md border p-3">
                      <summary className="cursor-pointer font-medium">チャネル編集</summary>
                      <form action={updateNotificationChannel} className="mt-3 grid gap-3">
                        <input type="hidden" name="id" value={channel.id} />
                        <Field label="チャネル名"><TextInput name="name" defaultValue={channel.name} /></Field>
                        <Field label="種別">
                          <Select name="channelType" defaultValue={channel.channelType}>
                            <option value="email">メール</option>
                            <option value="slack">Slack</option>
                            <option value="chatwork">Chatwork</option>
                            <option value="teams">Teams</option>
                            <option value="webhook">Webhook</option>
                          </Select>
                        </Field>
                        <Field label="送信先"><TextInput name="target" defaultValue={channel.target} /></Field>
                        <Field label="secretRef" optional hint="Webhook系は必須。環境変数名のみ"><TextInput name="secretRef" required={false} defaultValue={channel.secretRef} /></Field>
                        <Field label="対象イベント" hint="all または実装済みイベント名のカンマ区切り。例: usage_log_human_review_missing,monthly_report_created"><TextInput name="eventTypes" defaultValue={channel.eventTypes} /></Field>
                        <label className="flex items-center gap-2 text-sm font-medium">
                          <input name="enabled" defaultChecked={channel.enabled} type="checkbox" />
                          有効化する
                        </label>
                        <Field label="メモ" optional><TextArea name="notes" required={false} defaultValue={channel.notes} /></Field>
                        <Button size="sm" type="submit">保存</Button>
                      </form>
                    </details>
                  </CardContent>
                </Card>
              ))}
              {notificationChannels.length === 0 ? (
                <EmptyState
                  className="md:col-span-2"
                  title="外部通知チャネルはまだありません"
                  description="メール、Slack、Chatwork、Teamsなどの通知先を登録すると、通知作成時に送信予定ログを残せます。"
                />
              ) : null}
            </div>
          </Panel>
        ) : null}

        {isAdmin ? (
          <Panel
            id="organization-settings"
            title="組織設定"
            description="本番運用に向けたデータ保持期間、セキュリティ連絡先、運用メモを管理します。自動削除やDLP監視ではなく、保持方針の台帳として扱います。"
            icon={<ShieldCheck className="size-4" aria-hidden="true" />}
          >
            <Card className="rounded-md">
              <CardHeader>
                <CardTitle>データ保持・連絡先</CardTitle>
                <CardDescription>
                  AI利用申請、利用ログ、広告表現チェック、監査ログ、共有レポートなどの保持目安を組織単位で残します。
                </CardDescription>
              </CardHeader>
              <CardContent>
                <form action={updateOrganizationSettings} className="grid gap-3 md:grid-cols-2">
                  <Field label="データ保持期間（日）" hint="30〜3650日の範囲で指定してください。">
                    <TextInput
                      name="dataRetentionDays"
                      type="number"
                      min={30}
                      max={3650}
                      defaultValue={user.organization.dataRetentionDays}
                    />
                  </Field>
                  <Field label="セキュリティ連絡先メール" optional>
                    <TextInput
                      name="securityContactEmail"
                      type="email"
                      required={false}
                      defaultValue={user.organization.securityContactEmail}
                    />
                  </Field>
                  <Field label="運用メモ" optional>
                    <TextArea
                      name="securityNotes"
                      required={false}
                      defaultValue={user.organization.securityNotes}
                      placeholder="例: 共有レポートは原則90日で失効、監査ログは3年保持。"
                    />
                  </Field>
                  <Button className="md:col-span-2" type="submit">
                    <ShieldCheck className="size-4" />
                    組織設定を保存
                  </Button>
                </form>
              </CardContent>
            </Card>
          </Panel>
        ) : null}

        {isAdmin ? (
          <Panel
            id="security-integrations"
            title="SSO / 外部APIキー"
            description="本番運用に向けた認証・外部連携の管理です。OIDC SSOログインと、共有レポート・クライアント/案件・テンプレート・資産カタログ・AI利用申請・利用ログ・広告表現チェックの外部APIを利用できます。SAMLは設定台帳です。"
            icon={<KeyRound className="size-4" aria-hidden="true" />}
          >
            <div className="grid gap-3 xl:grid-cols-2">
              <Card className="rounded-md">
                <CardHeader>
                  <CardTitle>SSO設定を追加</CardTitle>
                  <CardDescription>
                    Google Workspace、Microsoft Entra IDなどのOIDC接続情報を登録します。クライアントシークレットや証明書本文は保存せず、secretRefとして参照名だけを残します。
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  <form action={createSsoSetting} className="grid gap-3 md:grid-cols-2">
                    <Field label="方式">
                      <Select name="providerType" defaultValue="oidc">
                        <option value="oidc">OIDC</option>
                        <option value="saml">SAML</option>
                      </Select>
                    </Field>
                    <Field label="設定名">
                      <TextInput name="name" defaultValue="Google Workspace SSO" />
                    </Field>
                    <Field label="対象ドメイン">
                      <TextInput name="domain" defaultValue="agency.example.jp" />
                    </Field>
                    <Field label="許可ロール" hint="OWNER,ADMIN,MANAGER,REVIEWER,MEMBER,VIEWER のカンマ区切り">
                      <TextInput name="allowedRoles" defaultValue="MEMBER,VIEWER" />
                    </Field>
                    <Field label="Issuer" optional>
                      <TextInput name="issuer" required={false} placeholder="https://accounts.google.com" />
                    </Field>
                    <Field label="SSO URL" optional>
                      <TextInput name="ssoUrl" required={false} placeholder="OIDCのauthorization_endpoint。空欄ならIssuerのDiscoveryを使います。" />
                    </Field>
                    <Field label="Client ID" optional>
                      <TextInput name="clientId" required={false} />
                    </Field>
                    <Field label="secretRef" optional hint="環境変数名のみ。シークレット本文は保存しません">
                      <TextInput name="secretRef" required={false} placeholder="GOOGLE_SSO_CLIENT_SECRET" />
                    </Field>
                    <Field label="certificateRef" optional hint="環境変数名またはシークレット名のみ">
                      <TextInput name="certificateRef" required={false} placeholder="GOOGLE_SAML_CERT" />
                    </Field>
                    <div className="grid gap-2 pt-6 text-sm font-medium">
                      <label className="flex items-center gap-2">
                        <input name="enabled" type="checkbox" />
                        有効化する
                      </label>
                      <label className="flex items-center gap-2">
                        <input name="enforced" type="checkbox" />
                        このドメインではSSO必須にする
                      </label>
                    </div>
                    <Field label="メモ" optional>
                      <TextArea name="notes" required={false} defaultValue="OIDCはログイン画面から利用できます。SAMLは設定台帳として管理します。" />
                    </Field>
                    <Button className="md:col-span-2" type="submit">
                      <Plus className="size-4" />
                      SSO設定を追加
                    </Button>
                  </form>
                </CardContent>
              </Card>

              <Card className="rounded-md">
                <CardHeader>
                  <CardTitle>外部APIキーを追加</CardTitle>
                  <CardDescription>
                    共有レポート参照APIなどで使うキーです。キー本体は保存せず、prefixとhashのみを保持します。
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  <form action="/api/api-keys/create" className="grid gap-3 md:grid-cols-2" method="post">
                    <Field label="キー名">
                      <TextInput name="name" defaultValue="月次レポート参照キー" />
                    </Field>
                    <Field label="ステータス">
                      <Select name="status" defaultValue="active">
                        <option value="active">有効</option>
                        <option value="disabled">無効</option>
                      </Select>
                    </Field>
                    <Field label="スコープ" hint="利用可能: read:reports, read:clients, read:tools, read:policies, read:templates, read:marketplace_assets, read:training, read:requests, read:usage_logs, read:metrics, read:audit_logs, read:billing, read:creative_reviews, write:requests, write:usage_logs, write:creative_reviews, write:training_completions, write:marketplace_installs">
                      <TextInput name="scopes" defaultValue="read:reports,read:clients,read:tools,read:policies,read:templates,read:marketplace_assets,read:training,read:requests,read:usage_logs,read:metrics,read:audit_logs,read:billing,read:creative_reviews,write:requests,write:usage_logs,write:creative_reviews,write:training_completions,write:marketplace_installs" />
                    </Field>
                    <Field label="有効期限" optional>
                      <TextInput name="expiresAt" type="date" required={false} />
                    </Field>
                    <Field label="キー本文" optional hint="外部APIで使う値。aip_で始まる24文字以上。空欄の場合は内部生成します。">
                      <TextInput name="secret" required={false} placeholder="aip_xxxxxxxxxxxxxxxxxxxxxxxx" />
                    </Field>
                    <p className="rounded-md bg-muted p-3 text-xs text-muted-foreground md:col-span-2">
                      キー本文はDBに保存せず、prefixとhashだけを保持します。作成後の画面で一度だけ表示されるため、安全な保管先に保存してください。
                    </p>
                    <Button className="md:col-span-2" type="submit">
                      <Plus className="size-4" />
                      APIキーを追加
                    </Button>
                  </form>
                </CardContent>
              </Card>
            </div>

            <div className="grid gap-3 xl:grid-cols-2">
              <div className="space-y-3">
                <h3 className="text-sm font-semibold">SSO設定一覧</h3>
                {ssoSettings.map((setting) => (
                  <Card className="rounded-md" key={setting.id}>
                    <CardHeader>
                      <div className="flex items-start justify-between gap-2">
                        <div className="space-y-2">
                          <div className="flex flex-wrap gap-2">
                            <Badge variant={setting.enabled ? "default" : "secondary"}>
                              {setting.enabled ? "有効" : "無効"}
                            </Badge>
                            <Badge variant={setting.enforced ? "destructive" : "outline"}>
                              {setting.enforced ? "SSO必須" : "任意"}
                            </Badge>
                            <Badge variant="outline">{ssoProviderTypeLabel(setting.providerType)}</Badge>
                          </div>
                          <CardTitle className="text-base">{setting.name}</CardTitle>
                          <CardDescription>{setting.domain}</CardDescription>
                        </div>
                        <DeleteButton kind="sso_setting" id={setting.id} />
                      </div>
                    </CardHeader>
                    <CardContent className="space-y-3 text-sm">
                      <div className="grid gap-2 text-muted-foreground sm:grid-cols-2">
                        <p>Issuer: {setting.issuer ?? "未設定"}</p>
                        <p>SSO URL: {setting.ssoUrl ?? "未設定"}</p>
                        <p>Client ID: {setting.clientId ?? "未設定"}</p>
                        <p>secretRef: {setting.secretRef ?? "未設定"}</p>
                        <p>certificateRef: {setting.certificateRef ?? "未設定"}</p>
                        <p>許可ロール: {setting.allowedRoles}</p>
                      </div>
                      <p className="rounded-md bg-muted p-2 text-xs">{setting.notes || "メモはありません。"}</p>
                      <details className="rounded-md border p-3">
                        <summary className="cursor-pointer font-medium">SSO設定を編集</summary>
                        <form action={updateSsoSetting} className="mt-3 grid gap-3 md:grid-cols-2">
                          <input type="hidden" name="id" value={setting.id} />
                          <Field label="方式">
                            <Select name="providerType" defaultValue={setting.providerType}>
                              <option value="oidc">OIDC</option>
                              <option value="saml">SAML</option>
                            </Select>
                          </Field>
                          <Field label="設定名"><TextInput name="name" defaultValue={setting.name} /></Field>
                          <Field label="対象ドメイン"><TextInput name="domain" defaultValue={setting.domain} /></Field>
                          <Field label="許可ロール" hint="実在ロールのカンマ区切り"><TextInput name="allowedRoles" defaultValue={setting.allowedRoles} /></Field>
                          <Field label="Issuer" optional><TextInput name="issuer" required={false} defaultValue={setting.issuer} /></Field>
                          <Field label="SSO URL" optional><TextInput name="ssoUrl" required={false} defaultValue={setting.ssoUrl} /></Field>
                          <Field label="Client ID" optional><TextInput name="clientId" required={false} defaultValue={setting.clientId} /></Field>
                          <Field label="secretRef" optional hint="環境変数名のみ"><TextInput name="secretRef" required={false} defaultValue={setting.secretRef} /></Field>
                          <Field label="certificateRef" optional hint="環境変数名またはシークレット名のみ"><TextInput name="certificateRef" required={false} defaultValue={setting.certificateRef} /></Field>
                          <div className="grid gap-2 pt-6 text-sm font-medium">
                            <label className="flex items-center gap-2">
                              <input name="enabled" defaultChecked={setting.enabled} type="checkbox" />
                              有効化する
                            </label>
                            <label className="flex items-center gap-2">
                              <input name="enforced" defaultChecked={setting.enforced} type="checkbox" />
                              SSO必須にする
                            </label>
                          </div>
                          <Field label="メモ" optional><TextArea name="notes" required={false} defaultValue={setting.notes} /></Field>
                          <Button className="md:col-span-2" size="sm" type="submit">保存</Button>
                        </form>
                      </details>
                    </CardContent>
                  </Card>
                ))}
                {ssoSettings.length === 0 ? (
                  <EmptyState
                    title="SSO設定はまだありません"
                    description="OIDCまたはSAMLの接続予定情報を登録すると、認証方式、対象ドメイン、secretRefを監査できるようになります。"
                  />
                ) : null}
              </div>

              <div className="space-y-3">
                <h3 className="text-sm font-semibold">外部APIキー一覧</h3>
                {apiKeys.map((key) => (
                  <Card className="rounded-md" key={key.id}>
                    <CardHeader>
                      <div className="flex items-start justify-between gap-2">
                        <div className="space-y-2">
                          <div className="flex flex-wrap gap-2">
                            <Badge variant={key.status === "active" ? "default" : "secondary"}>
                              {apiKeyStatusLabel(key.status)}
                            </Badge>
                            <Badge variant="outline">{key.keyPrefix}...</Badge>
                          </div>
                          <CardTitle className="text-base">{key.name}</CardTitle>
                          <CardDescription>
                            作成者: {key.createdBy?.name ?? "不明"} / 作成日: {formatDate(key.createdAt)}
                          </CardDescription>
                        </div>
                        <DeleteButton kind="api_key" id={key.id} />
                      </div>
                    </CardHeader>
                    <CardContent className="space-y-3 text-sm">
                      <div className="grid gap-2 text-muted-foreground sm:grid-cols-2">
                        <p>スコープ: {key.scopes}</p>
                        <p>有効期限: {formatDate(key.expiresAt)}</p>
                        <p>最終利用: {formatDate(key.lastUsedAt)}</p>
                        <p>保存形式: prefix + hash</p>
                      </div>
                      <details className="rounded-md border p-3">
                        <summary className="cursor-pointer font-medium">APIキー設定を編集</summary>
                        <form action={updateApiKey} className="mt-3 grid gap-3 md:grid-cols-2">
                          <input type="hidden" name="id" value={key.id} />
                          <Field label="キー名"><TextInput name="name" defaultValue={key.name} /></Field>
                          <Field label="ステータス">
                            <Select name="status" defaultValue={key.status}>
                              <option value="active">有効</option>
                              <option value="disabled">無効</option>
                              <option value="expired">期限切れ</option>
                            </Select>
                          </Field>
                          <Field label="スコープ" hint="利用可能: read:reports, read:clients, read:tools, read:policies, read:templates, read:marketplace_assets, read:training, read:requests, read:usage_logs, read:metrics, read:audit_logs, read:billing, read:creative_reviews, write:requests, write:usage_logs, write:creative_reviews, write:training_completions, write:marketplace_installs"><TextInput name="scopes" defaultValue={key.scopes} /></Field>
                          <Field label="有効期限" optional>
                            <TextInput name="expiresAt" type="date" required={false} defaultValue={dateInput(key.expiresAt)} />
                          </Field>
                          <Button className="md:col-span-2" size="sm" type="submit">保存</Button>
                        </form>
                      </details>
                    </CardContent>
                  </Card>
                ))}
                {apiKeys.length === 0 ? (
                  <EmptyState
                    title="外部APIキーはまだありません"
                    description="APIキーを作成すると、共有レポート、クライアント/案件、AIツール、社内ルール、プロンプトテンプレート、資産カタログ、研修、AI利用申請、利用ログ、KPI、監査ログ、契約/請求、広告表現チェックの参照や、外部システムからの申請作成・利用ログ登録・広告表現チェック作成・研修完了同期・公開資産展開を利用できます。"
                  />
                ) : null}
              </div>
            </div>
          </Panel>
        ) : null}

        {isAdmin ? (
          <Panel
            id="implementation-packages"
            title="導入支援パッケージ"
            description="本番ADRのConsulting-enabled SaaSに向けて、初期診断、ルール整備、研修、テンプレート展開、月次レビューなどの支援タスクを管理します。"
            icon={<ClipboardCheck className="size-4" aria-hidden="true" />}
          >
            <div className="grid gap-3 lg:grid-cols-[0.9fr_1.5fr]">
              <Card className="rounded-md">
                <CardHeader>
                  <CardTitle>パッケージを追加</CardTitle>
                  <CardDescription>
                    広告会社へのAI導入支援を、期間・担当コンサル・タスク単位で管理します。
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  <form action={createImplementationPackage} className="grid gap-3">
                    <Field label="パッケージ名">
                      <TextInput name="title" defaultValue="広告会社向けAI導入支援パッケージ" />
                    </Field>
                    <Field label="ステータス">
                      <Select name="status" defaultValue="proposed">
                        <option value="proposed">提案中</option>
                        <option value="in_progress">進行中</option>
                        <option value="completed">完了</option>
                      </Select>
                    </Field>
                    <div className="grid gap-3 sm:grid-cols-2">
                      <Field label="開始日" optional>
                        <TextInput name="startDate" type="date" required={false} />
                      </Field>
                      <Field label="終了日" optional>
                        <TextInput name="endDate" type="date" required={false} />
                      </Field>
                    </div>
                    <Field label="担当コンサルタント">
                      <TextInput name="consultantName" defaultValue="AI導入コンサルタント" />
                    </Field>
                    <Field label="メモ" optional>
                      <TextArea
                        name="notes"
                        required={false}
                        defaultValue="初期診断、社内ルール整備、研修、テンプレート展開、月次レビューをまとめて支援します。"
                      />
                    </Field>
                    <Button type="submit">
                      <Plus className="size-4" />
                      パッケージを追加
                    </Button>
                  </form>
                </CardContent>
              </Card>

              <div className="space-y-3">
                {implementationPackages.map((implementationPackage) => {
                  const doneTasks = implementationPackage.tasks.filter((task) => task.status === "done").length;
                  const taskProgress = percent(doneTasks, implementationPackage.tasks.length);
                  return (
                    <Card className="rounded-md" key={implementationPackage.id}>
                      <CardHeader>
                        <div className="flex flex-wrap items-start justify-between gap-3">
                          <div className="space-y-2">
                            <div className="flex flex-wrap gap-2">
                              <Badge
                                className={implementationStatusClass(implementationPackage.status)}
                                variant="outline"
                              >
                                {implementationPackageStatusLabel(implementationPackage.status)}
                              </Badge>
                              <Badge variant="secondary">
                                {doneTasks} / {implementationPackage.tasks.length} タスク完了
                              </Badge>
                            </div>
                            <CardTitle className="text-base">{implementationPackage.title}</CardTitle>
                            <CardDescription>
                              {implementationPackage.consultantName} / {formatDate(implementationPackage.startDate)} -{" "}
                              {formatDate(implementationPackage.endDate)}
                            </CardDescription>
                          </div>
                          <DeleteButton kind="implementation_package" id={implementationPackage.id} />
                        </div>
                      </CardHeader>
                      <CardContent className="space-y-4">
                        <div className="space-y-2">
                          <div className="flex items-center justify-between text-xs text-muted-foreground">
                            <span>支援タスク進捗</span>
                            <span>{taskProgress}%</span>
                          </div>
                          <ProgressBar value={taskProgress} />
                        </div>
                        <p className="rounded-md bg-muted p-3 text-xs text-muted-foreground">
                          {implementationPackage.notes || "メモはありません。"}
                        </p>

                        <details className="rounded-md border p-3">
                          <summary className="cursor-pointer text-sm font-medium">パッケージを編集</summary>
                          <form action={updateImplementationPackage} className="mt-3 grid gap-3 md:grid-cols-2">
                            <input type="hidden" name="id" value={implementationPackage.id} />
                            <Field label="パッケージ名">
                              <TextInput name="title" defaultValue={implementationPackage.title} />
                            </Field>
                            <Field label="ステータス">
                              <Select name="status" defaultValue={implementationPackage.status}>
                                <option value="proposed">提案中</option>
                                <option value="in_progress">進行中</option>
                                <option value="completed">完了</option>
                              </Select>
                            </Field>
                            <Field label="開始日" optional>
                              <TextInput
                                name="startDate"
                                type="date"
                                required={false}
                                defaultValue={dateInput(implementationPackage.startDate)}
                              />
                            </Field>
                            <Field label="終了日" optional>
                              <TextInput
                                name="endDate"
                                type="date"
                                required={false}
                                defaultValue={dateInput(implementationPackage.endDate)}
                              />
                            </Field>
                            <Field label="担当コンサルタント">
                              <TextInput name="consultantName" defaultValue={implementationPackage.consultantName} />
                            </Field>
                            <Field label="メモ" optional>
                              <TextArea name="notes" required={false} defaultValue={implementationPackage.notes} />
                            </Field>
                            <Button className="md:col-span-2" size="sm" type="submit">
                              保存
                            </Button>
                          </form>
                        </details>

                        <div className="space-y-2">
                          <h3 className="text-sm font-semibold">支援タスク</h3>
                          {implementationPackage.tasks.map((task) => (
                            <div className="rounded-md border p-3" key={task.id}>
                              <div className="flex flex-wrap items-start justify-between gap-2">
                                <div className="space-y-1">
                                  <Badge className={implementationStatusClass(task.status)} variant="outline">
                                    {implementationTaskStatusLabel(task.status)}
                                  </Badge>
                                  <p className="font-medium">{task.title}</p>
                                  <p className="text-xs text-muted-foreground">
                                    担当: {task.assignee?.name ?? "未設定"} / 期限: {formatDate(task.dueDate)}
                                  </p>
                                </div>
                                <DeleteButton kind="implementation_task" id={task.id} />
                              </div>
                              {task.description ? (
                                <p className="mt-2 text-sm text-muted-foreground">{task.description}</p>
                              ) : null}
                              <details className="mt-3 rounded-md bg-muted p-3">
                                <summary className="cursor-pointer text-sm font-medium">タスクを編集</summary>
                                <form action={updateImplementationTask} className="mt-3 grid gap-3 md:grid-cols-2">
                                  <input type="hidden" name="id" value={task.id} />
                                  <Field label="タスク名">
                                    <TextInput name="title" defaultValue={task.title} />
                                  </Field>
                                  <Field label="ステータス">
                                    <Select name="status" defaultValue={task.status}>
                                      <option value="todo">未着手</option>
                                      <option value="in_progress">進行中</option>
                                      <option value="done">完了</option>
                                      <option value="blocked">保留</option>
                                    </Select>
                                  </Field>
                                  <Field label="担当者" optional>
                                    <Select name="assigneeId" defaultValue={task.assigneeId} required={false}>
                                      <option value="">未設定</option>
                                      {users.map((targetUser) => (
                                        <option key={targetUser.id} value={targetUser.id}>
                                          {targetUser.name} / {targetUser.role}
                                        </option>
                                      ))}
                                    </Select>
                                  </Field>
                                  <Field label="期限" optional>
                                    <TextInput
                                      name="dueDate"
                                      type="date"
                                      required={false}
                                      defaultValue={dateInput(task.dueDate)}
                                    />
                                  </Field>
                                  <Field label="説明" optional>
                                    <TextArea name="description" required={false} defaultValue={task.description} />
                                  </Field>
                                  <Button className="md:col-span-2" size="sm" type="submit">
                                    保存
                                  </Button>
                                </form>
                              </details>
                            </div>
                          ))}
                          {implementationPackage.tasks.length === 0 ? (
                            <p className="rounded-md border p-3 text-sm text-muted-foreground">
                              タスクはまだありません。初期診断、ルール整備、研修、テンプレート展開、月次レビューなどを追加してください。
                            </p>
                          ) : null}
                        </div>

                        <details className="rounded-md border p-3">
                          <summary className="cursor-pointer text-sm font-medium">タスクを追加</summary>
                          <form action={createImplementationTask} className="mt-3 grid gap-3 md:grid-cols-2">
                            <input
                              type="hidden"
                              name="implementationPackageId"
                              value={implementationPackage.id}
                            />
                            <Field label="タスク名">
                              <TextInput name="title" defaultValue="月次レビュー資料の作成" />
                            </Field>
                            <Field label="ステータス">
                              <Select name="status" defaultValue="todo">
                                <option value="todo">未着手</option>
                                <option value="in_progress">進行中</option>
                                <option value="done">完了</option>
                                <option value="blocked">保留</option>
                              </Select>
                            </Field>
                            <Field label="担当者" optional>
                              <Select name="assigneeId" required={false}>
                                <option value="">未設定</option>
                                {users.map((targetUser) => (
                                  <option key={targetUser.id} value={targetUser.id}>
                                    {targetUser.name} / {targetUser.role}
                                  </option>
                                ))}
                              </Select>
                            </Field>
                            <Field label="期限" optional>
                              <TextInput name="dueDate" type="date" required={false} />
                            </Field>
                            <Field label="説明" optional>
                              <TextArea
                                name="description"
                                required={false}
                                defaultValue="利用ログ、研修完了率、広告表現チェック結果を整理して、次月の改善提案につなげます。"
                              />
                            </Field>
                            <Button className="md:col-span-2" size="sm" type="submit">
                              <Plus className="size-4" />
                              タスクを追加
                            </Button>
                          </form>
                        </details>
                      </CardContent>
                    </Card>
                  );
                })}
                {implementationPackages.length === 0 ? (
                  <EmptyState
                    title="導入支援パッケージはまだありません"
                    description="AI導入支援をSaaS上で型化するため、初期診断、ルール整備、研修、テンプレート展開、月次レビューのタスクを登録してください。"
                  />
                ) : null}
              </div>
            </div>
          </Panel>
        ) : null}

        {isAdmin ? (
          <section id="setup" className="mt-4 scroll-mt-24">
            <Card className="rounded-md">
              <CardHeader>
                <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
                  <div>
                    <CardTitle>AI導入セットアップ</CardTitle>
                    <CardDescription>
                      初回導入時に必要な設定を営業デモでも説明しやすい順序で確認できます。
                    </CardDescription>
                  </div>
                  <div className="min-w-44">
                    <div className="flex items-center justify-between text-sm">
                      <span className="text-muted-foreground">進捗</span>
                      <span className="font-semibold">{setupProgress}%</span>
                    </div>
                    <div className="mt-2">
                      <ProgressBar value={setupProgress} />
                    </div>
                  </div>
                </div>
              </CardHeader>
              <CardContent>
                <div className="grid gap-2 md:grid-cols-2 xl:grid-cols-5">
                  {setupItems.map((item) => (
                    <div className="rounded-md border p-3" key={item.label}>
                      <div className="flex items-start justify-between gap-2">
                        <div className="space-y-1">
                          <Badge variant={item.done ? "default" : "secondary"}>
                            {item.done ? "完了" : "未完了"}
                          </Badge>
                          <p className="text-sm font-medium">{item.label}</p>
                        </div>
                        <Button asChild size="sm" variant="ghost">
                          <a href={item.href} title={item.action}>
                            <ArrowRight className="size-4" aria-hidden="true" />
                          </a>
                        </Button>
                      </div>
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>
          </section>
        ) : null}

        {isAdmin ? (
          <Panel
            id="billing"
            title="契約 / プラン管理"
            description="本番運用に向けた契約状態、席数、請求予定額、Stripe Checkout / Customer Portal、外部決済Webhookを管理します。"
            icon={<CreditCard className="size-4" aria-hidden="true" />}
          >
            {subscription ? (
              <div className="grid gap-3 lg:grid-cols-[1fr_1.4fr]">
                <Card className="rounded-md">
                  <CardHeader>
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <CardTitle>{subscription.billingPlan.name}</CardTitle>
                        <CardDescription>{subscription.billingPlan.description}</CardDescription>
                      </div>
                      <Badge className={subscriptionStatusClass(subscription.status)} variant="outline">
                        {subscriptionStatusLabel(subscription.status)}
                      </Badge>
                    </div>
                  </CardHeader>
                  <CardContent className="space-y-4 text-sm">
                    <div className="grid gap-3 sm:grid-cols-2">
                      <div className="rounded-md border p-3">
                        <p className="text-xs text-muted-foreground">利用席数</p>
                        <p className="mt-1 text-lg font-semibold">
                          {users.length} / {subscription.seatLimit}席
                        </p>
                        <ProgressBar value={subscriptionSeatUsage} />
                        {subscriptionSeatOver ? (
                          <p className="mt-1 text-xs text-destructive">契約席数を超過しています。</p>
                        ) : null}
                      </div>
                      <div className="rounded-md border p-3">
                        <p className="text-xs text-muted-foreground">次回請求予定額</p>
                        <p className="mt-1 text-lg font-semibold">{formatCurrency(subscription.nextBillingAmount)}</p>
                        <p className="text-xs text-muted-foreground">
                          基本月額: {formatCurrency(subscription.billingPlan.monthlyPrice)}
                        </p>
                      </div>
                    </div>
                    <div className="grid gap-2 text-muted-foreground sm:grid-cols-2">
                      <p>トライアル終了: {formatDate(subscription.trialEndsAt)}</p>
                      <p>契約期間: {formatDate(subscription.currentPeriodStart)} - {formatDate(subscription.currentPeriodEnd)}</p>
                      <p>支払方法: {paymentMethodLabel(subscription.paymentMethod)}</p>
                      <p>請求連絡先: {subscription.billingContactEmail ?? "未設定"}</p>
                      <p>Customer ID: {subscription.externalCustomerId ?? "未接続"}</p>
                      <p>Subscription ID: {subscription.externalSubscriptionId ?? "未接続"}</p>
                    </div>
                    <p className="rounded-md bg-muted p-3 text-xs">{subscription.notes || "契約メモは未登録です。"}</p>
                    {params.billingError ? (
                      <p className="rounded-md border border-destructive/30 bg-destructive/10 p-3 text-xs text-destructive">
                        Stripe連携に失敗しました。STRIPE_SECRET_KEY、Price ID、Customer ID、Customer Portal設定を確認してください。
                      </p>
                    ) : null}
                    <div className="grid gap-2 sm:grid-cols-2">
                      <form action="/api/billing/checkout" className="grid gap-2" method="post">
                        <Select name="billingPlanId" defaultValue={subscription.billingPlanId}>
                          {billingPlans.map((plan) => (
                            <option key={plan.id} value={plan.id}>
                              {plan.name} / {formatCurrency(plan.monthlyPrice)}
                            </option>
                          ))}
                        </Select>
                        <Button className="w-full" type="submit" variant="outline">
                          Stripe Checkoutへ進む
                        </Button>
                      </form>
                      <form action="/api/billing/portal" className="flex items-end" method="post">
                        <Button className="w-full" type="submit" variant="outline">
                          Customer Portalを開く
                        </Button>
                      </form>
                    </div>
                  </CardContent>
                </Card>

                <Card className="rounded-md">
                  <CardHeader>
                    <CardTitle>契約情報を更新</CardTitle>
                    <CardDescription>
                      社内管理値を更新します。Stripe Checkout / Customer Portalの結果はWebhookまたはイベントログで反映します。
                    </CardDescription>
                  </CardHeader>
                  <CardContent>
                    <form action={updateOrganizationSubscription} className="grid gap-3 md:grid-cols-2">
                      <input type="hidden" name="id" value={subscription.id} />
                      <Field label="プラン">
                        <Select name="billingPlanId" defaultValue={subscription.billingPlanId}>
                          {billingPlans.map((plan) => (
                            <option key={plan.id} value={plan.id}>
                              {plan.name} / {formatCurrency(plan.monthlyPrice)}
                            </option>
                          ))}
                        </Select>
                      </Field>
                      <Field label="契約ステータス">
                        <Select name="status" defaultValue={subscription.status}>
                          <option value="trialing">トライアル</option>
                          <option value="active">有効</option>
                          <option value="past_due">支払い確認中</option>
                          <option value="paused">一時停止</option>
                          <option value="canceled">解約</option>
                          <option value="unpaid">未払い</option>
                          <option value="incomplete">未完了</option>
                          <option value="incomplete_expired">未完了期限切れ</option>
                        </Select>
                      </Field>
                      <Field label="契約席数" hint="現在の利用者数は保存時に自動再計算されます。">
                        <TextInput name="seatLimit" type="number" min={1} defaultValue={subscription.seatLimit} />
                      </Field>
                      <Field label="次回請求予定額">
                        <TextInput name="nextBillingAmount" type="number" min={0} defaultValue={subscription.nextBillingAmount} />
                      </Field>
                      <Field label="支払方法">
                        <Select name="paymentMethod" defaultValue={subscription.paymentMethod}>
                          <option value="stripe">Stripe</option>
                          <option value="manual_invoice">請求書払い</option>
                          <option value="bank_transfer">銀行振込</option>
                          <option value="other">その他</option>
                        </Select>
                      </Field>
                      <Field label="請求連絡先メール" optional>
                        <TextInput name="billingContactEmail" type="email" required={false} defaultValue={subscription.billingContactEmail} />
                      </Field>
                      <Field label="トライアル終了日" optional>
                        <TextInput name="trialEndsAt" type="date" required={false} defaultValue={dateInput(subscription.trialEndsAt)} />
                      </Field>
                      <Field label="契約期間開始" optional>
                        <TextInput name="currentPeriodStart" type="date" required={false} defaultValue={dateInput(subscription.currentPeriodStart)} />
                      </Field>
                      <Field label="契約期間終了" optional>
                        <TextInput name="currentPeriodEnd" type="date" required={false} defaultValue={dateInput(subscription.currentPeriodEnd)} />
                      </Field>
                      <Field label="外部Customer ID" optional hint="Stripe IDなど。英数字、_、-、: のみ">
                        <TextInput name="externalCustomerId" required={false} defaultValue={subscription.externalCustomerId} />
                      </Field>
                      <Field label="外部Subscription ID" optional hint="Stripe IDなど。英数字、_、-、: のみ">
                        <TextInput name="externalSubscriptionId" required={false} defaultValue={subscription.externalSubscriptionId} />
                      </Field>
                      <Field label="契約メモ" optional>
                        <TextArea name="notes" required={false} defaultValue={subscription.notes} />
                      </Field>
                      <Button className="md:col-span-2" type="submit">
                        <CreditCard className="size-4" />
                        契約情報を保存
                      </Button>
                    </form>
                  </CardContent>
                </Card>

                <Card className="rounded-md lg:col-span-2">
                  <CardHeader>
                    <CardTitle>決済イベントログ</CardTitle>
                    <CardDescription>
                      外部決済から受け取ったWebhookの処理結果を確認します。受信APIは POST /api/billing/webhook、認証ヘッダーは x-billing-webhook-secret です。
                    </CardDescription>
                  </CardHeader>
                  <CardContent>
                    {billingEvents.length > 0 ? (
                      <div className="w-full min-w-0 overflow-x-auto">
                        <table className="w-full min-w-[760px] text-left text-sm">
                          <thead className="border-b text-muted-foreground">
                            <tr>
                              <th className="py-2 pr-4 font-medium">受信日時</th>
                              <th className="py-2 pr-4 font-medium">イベント</th>
                              <th className="py-2 pr-4 font-medium">処理状態</th>
                              <th className="py-2 pr-4 font-medium">金額</th>
                              <th className="py-2 pr-4 font-medium">外部ID</th>
                              <th className="py-2 font-medium">結果</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y">
                            {billingEvents.map((event) => (
                              <tr key={event.id}>
                                <td className="whitespace-nowrap py-3 pr-4 text-muted-foreground">
                                  {formatDate(event.createdAt)}
                                </td>
                                <td className="py-3 pr-4">
                                  <div className="font-medium">{event.eventType}</div>
                                  <div className="text-xs text-muted-foreground">{event.provider}</div>
                                </td>
                                <td className="py-3 pr-4">
                                  <Badge className={billingEventStatusClass(event.status)} variant="outline">
                                    {event.status}
                                  </Badge>
                                </td>
                                <td className="whitespace-nowrap py-3 pr-4">
                                  {event.amount === null ? "-" : `${formatCurrency(event.amount)} / ${event.currency}`}
                                </td>
                                <td className="py-3 pr-4 text-xs text-muted-foreground">
                                  <div>Customer: {event.externalCustomerId ?? "-"}</div>
                                  <div>Subscription: {event.externalSubscriptionId ?? "-"}</div>
                                </td>
                                <td className="max-w-72 py-3 text-xs text-muted-foreground">
                                  {event.errorMessage ?? (event.processedAt ? `処理日時: ${formatDate(event.processedAt)}` : "処理待ち")}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    ) : (
                      <EmptyState
                        title="決済イベントはまだありません"
                        description="BILLING_WEBHOOK_SECRETを設定し、外部決済側からWebhookを送ると受信履歴と契約反映結果がここに表示されます。"
                      />
                    )}
                  </CardContent>
                </Card>
              </div>
            ) : (
              <EmptyState
                title="契約情報がまだありません"
                description="マイグレーション適用後、組織にはトライアル契約が自動作成されます。見つからない場合はDB状態を確認してください。"
              />
            )}
          </Panel>
        ) : null}

        {isAdmin ? (
          <div className="mt-4 flex flex-wrap gap-2">
            <CsvLink href="/api/export/usage-logs" label="利用ログCSV" />
            <CsvLink href="/api/export/usage-requests" label="申請CSV" />
            <CsvLink href="/api/export/effectiveness" label="効果測定CSV" />
            <CsvLink href="/api/export/audit-logs" label="監査ログCSV" />
            <CsvLink href="/api/export/notification-deliveries" label="通知送信ログCSV" />
            <CsvLink href="/api/export/billing-events" label="決済イベントCSV" />
          </div>
        ) : null}

        <Panel
          id="effectiveness"
          title="効果測定ダッシュボード"
          description="利用ログの削減時間、品質、案件、業務種別を集計し、月次報告に使える形で確認します。"
          icon={<BarChart3 className="size-4" aria-hidden="true" />}
        >
          <div className="grid gap-4 lg:grid-cols-[1.2fr_0.8fr]">
            <Card className="rounded-md">
              <CardHeader>
                <CardTitle>業務別の削減時間</CardTitle>
                <CardDescription>広告文案、LP、SNS、媒体審査などのログから集計</CardDescription>
              </CardHeader>
              <CardContent className="space-y-3">
                {savedByWorkType.length === 0 ? (
                  <p className="text-sm text-muted-foreground">利用ログを登録すると表示されます。</p>
                ) : (
                  savedByWorkType.map(([workType, minutes]) => (
                    <div className="space-y-1" key={workType}>
                      <div className="flex justify-between text-sm">
                        <span>{workType}</span>
                        <span>{minutes}分</span>
                      </div>
                      <ProgressBar value={Math.max(8, Math.min(100, (minutes / Math.max(totalMinutesSaved, 1)) * 100))} />
                    </div>
                  ))
                )}
              </CardContent>
            </Card>
            <Card className="rounded-md">
              <CardHeader>
                <CardTitle>リスク確認</CardTitle>
                <CardDescription>AI監視ではなく、自己申告ログから定着状況を確認</CardDescription>
              </CardHeader>
              <CardContent className="space-y-3 text-sm">
                <div className="flex justify-between">
                  <span className="text-muted-foreground">リスクインシデント</span>
                  <span>{logs.filter((log) => log.riskIncident).length}件</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">登録済みAIツール</span>
                  <span>{tools.length}件</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">承認済みツール</span>
                  <span>{tools.filter((tool) => tool.approved).length}件</span>
                </div>
              </CardContent>
            </Card>
          </div>
        </Panel>

        <Panel
          id="diagnosis-report"
          title="AI導入診断レポート"
          description="営業デモや初回提案で使えるよう、診断結果を成熟度・リスク・推奨施策として整理します。"
          icon={<ShieldCheck className="size-4" aria-hidden="true" />}
        >
          <div className="grid gap-4 lg:grid-cols-[0.8fr_1.2fr]">
            <Card className="rounded-md">
              <CardHeader>
                <CardTitle>総合判定</CardTitle>
                <CardDescription>{diagnosisComment}</CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="rounded-md border p-4">
                    <p className="text-sm text-muted-foreground">AI導入成熟度スコア</p>
                    <p className="mt-1 text-3xl font-semibold">{maturityScore}</p>
                  </div>
                  <div className="rounded-md border p-4">
                    <p className="text-sm text-muted-foreground">AI運用リスクスコア</p>
                    <p className="mt-1 text-3xl font-semibold">{riskScore}</p>
                  </div>
                </div>
                <div className="rounded-md bg-muted p-4">
                  <p className="text-sm text-muted-foreground">総合判定</p>
                  <p className="mt-1 text-xl font-semibold">{overallJudgement}</p>
                </div>
                {isAdmin && latestAssessment ? (
                  <form action={createRoadmapFromAssessment}>
                    <input type="hidden" name="assessmentId" value={latestAssessment.id} />
                    <Button className="w-full" type="submit">
                      <GanttChartSquare className="size-4" aria-hidden="true" />
                      この診断結果からロードマップを作成
                    </Button>
                  </form>
                ) : null}
              </CardContent>
            </Card>
            <Card className="rounded-md">
              <CardHeader>
                <CardTitle>優先対応サマリー</CardTitle>
                <CardDescription>現在の課題から次の30日でやることまでを一枚で確認</CardDescription>
              </CardHeader>
              <CardContent className="grid gap-4 md:grid-cols-2">
                <div>
                  <p className="text-sm font-semibold">現在の課題</p>
                  <ul className="mt-2 space-y-2 text-sm text-muted-foreground">
                    {(currentIssues.length > 0 ? currentIssues : ["大きな未整備項目はありません。効果測定とテンプレート標準化を継続しましょう。"]).map((issue) => (
                      <li key={issue}>・{issue}</li>
                    ))}
                  </ul>
                </div>
                <div>
                  <p className="text-sm font-semibold">優先対応項目</p>
                  <ul className="mt-2 space-y-2 text-sm text-muted-foreground">
                    {priorityActions.map((action) => (
                      <li key={action}>・{action}</li>
                    ))}
                  </ul>
                </div>
                <div>
                  <p className="text-sm font-semibold">推奨ロードマップ</p>
                  <ul className="mt-2 space-y-2 text-sm text-muted-foreground">
                    {latestDiagnosisRecommendations.roadmapItems.map((item) => (
                      <li key={item}>・{item}</li>
                    ))}
                  </ul>
                </div>
                <div>
                  <p className="text-sm font-semibold">推奨ルール</p>
                  <ul className="mt-2 space-y-2 text-sm text-muted-foreground">
                    {latestDiagnosisRecommendations.rules.map((item) => (
                      <li key={item}>・{item}</li>
                    ))}
                  </ul>
                </div>
                <div>
                  <p className="text-sm font-semibold">推奨研修</p>
                  <ul className="mt-2 space-y-2 text-sm text-muted-foreground">
                    {latestDiagnosisRecommendations.trainings.map((item) => (
                      <li key={item}>・{item}</li>
                    ))}
                  </ul>
                </div>
                <div>
                  <p className="text-sm font-semibold">推奨プロンプトテンプレート</p>
                  <ul className="mt-2 space-y-2 text-sm text-muted-foreground">
                    {latestDiagnosisRecommendations.templates.map((item) => (
                      <li key={item}>・{item}</li>
                    ))}
                  </ul>
                </div>
                <div className="md:col-span-2">
                  <p className="text-sm font-semibold">次の30日でやること</p>
                  <div className="mt-2 grid gap-2 md:grid-cols-3">
                    {["承認フローを全社に周知", "研修未完了者をフォロー", "削減時間を月次レポート化"].map((item) => (
                      <div className="rounded-md border p-3 text-sm" key={item}>{item}</div>
                    ))}
                  </div>
                </div>
              </CardContent>
            </Card>
          </div>
        </Panel>

        {canViewReports ? (
          <Panel
            id="monthly-report"
            title="月次AI活用レポート"
            description="経営者・管理者・導入支援担当者に、生成AI導入の効果と運用リスクを説明するための月次サマリーです。"
            icon={<CalendarDays className="size-4" aria-hidden="true" />}
          >
            <Card className="rounded-md border-primary/20 bg-primary/5">
              <CardHeader>
                <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
                  <div>
                    <CardTitle>レポート条件</CardTitle>
                    <CardDescription>
                      {formatDate(reportStart)} から {formatDate(reportEnd)} までを集計。推定削減コスト = 総削減時間 x 時給単価で算出します。
                    </CardDescription>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <ReportToneBadge label={`時給 ${formatCurrency(hourlyRate)}`} tone="neutral" />
                    <ReportToneBadge label={`削減 ${formatSavedTime(monthlyMinutesSaved)}`} tone="good" />
                  </div>
                </div>
              </CardHeader>
              <CardContent>
                <form className="grid gap-3 md:grid-cols-4" method="get" action="/">
                  <Field label="開始日" optional>
                    <TextInput name="from" type="date" defaultValue={dateInput(reportStart)} required={false} />
                  </Field>
                  <Field label="終了日" optional>
                    <TextInput name="to" type="date" defaultValue={dateInput(reportEnd)} required={false} />
                  </Field>
                  <Field label="時給単価(円)" hint="削減時間から概算コストを算出するための社内目安です。">
                    <TextInput name="hourlyRate" type="number" defaultValue={hourlyRate} min={0} />
                  </Field>
                  <div className="flex items-end">
                    <Button type="submit" className="w-full">集計する</Button>
                  </div>
                </form>
                {isAdmin ? (
                  <form action={createMonthlyReportSnapshot} className="mt-4 grid gap-3 border-t pt-4 md:grid-cols-5">
                    <Field label="共有レポート名">
                      <TextInput
                        name="title"
                        defaultValue={`${reportStart.getFullYear()}年${reportStart.getMonth() + 1}月 AI活用レポート`}
                      />
                    </Field>
                    <Field label="開始日">
                      <TextInput name="periodStart" type="date" defaultValue={dateInput(reportStart)} />
                    </Field>
                    <Field label="終了日">
                      <TextInput name="periodEnd" type="date" defaultValue={dateInput(reportEnd)} />
                    </Field>
                    <Field label="時給単価" hint="0以上の整数">
                      <TextInput name="hourlyRate" type="number" defaultValue={hourlyRate} min={0} step={1} />
                    </Field>
                    <Field label="有効期限" optional>
                      <TextInput name="expiresAt" type="date" required={false} />
                    </Field>
                    <Field label="アクセスコード" optional hint="設定する場合は8文字以上。URLには含めません">
                      <TextInput
                        name="accessCode"
                        required={false}
                        placeholder="共有先に別送する任意コード"
                      />
                    </Field>
                    <Button className="md:col-span-5" type="submit">
                      <Plus className="size-4" />
                      共有レポートを作成
                    </Button>
                  </form>
                ) : null}
              </CardContent>
            </Card>

            {isAdmin ? (
              <Card className="rounded-md">
                <CardHeader>
                  <CardTitle>共有レポートURL</CardTitle>
                  <CardDescription>
                    作成済みスナップショットです。共有URLはログイン不要で閲覧できます。クライアント名などの扱いに注意してください。
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-3 text-sm">
                  {reportSnapshots.map((snapshot) => (
                    <div className="rounded-md border p-3" key={snapshot.id}>
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div>
                          <p className="font-medium">{snapshot.title}</p>
                          <div className="mt-1 flex flex-wrap gap-2">
                            <Badge variant={snapshot.status === "published" ? "default" : "secondary"}>
                              {reportSnapshotStatusLabel(snapshot.status)}
                            </Badge>
                            {snapshot.expiresAt && snapshot.expiresAt < new Date() ? (
                              <Badge variant="secondary">期限切れ</Badge>
                            ) : null}
                          </div>
                          <p className="text-xs text-muted-foreground">
                            {formatDate(snapshot.periodStart)} - {formatDate(snapshot.periodEnd)} / 作成者:{" "}
                            {snapshot.createdBy?.name ?? "不明"} / 期限: {formatDate(snapshot.expiresAt)}
                          </p>
                          {snapshot.accessCodeHash ? (
                            <Badge className="mt-2" variant="secondary">
                              アクセスコード保護
                            </Badge>
                          ) : null}
                          <a
                            className="mt-2 block break-all text-primary underline-offset-4 hover:underline"
                            href={`/reports/${snapshot.shareToken}`}
                            target="_blank"
                            rel="noreferrer"
                          >
                            /reports/{snapshot.shareToken}
                          </a>
                          <a
                            className="mt-1 inline-flex text-xs text-primary underline-offset-4 hover:underline"
                            href={`/reports/${snapshot.shareToken}/pdf`}
                            target="_blank"
                            rel="noreferrer"
                          >
                            PDFをダウンロード
                          </a>
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                          <form action={updateReportSnapshotStatus}>
                            <input type="hidden" name="id" value={snapshot.id} />
                            <input
                              type="hidden"
                              name="status"
                              value={snapshot.status === "published" ? "expired" : "published"}
                            />
                            <Button size="sm" type="submit" variant="outline">
                              {snapshot.status === "published" ? "失効" : "再公開"}
                            </Button>
                          </form>
                          <DeleteButton kind="report_snapshot" id={snapshot.id} />
                        </div>
                      </div>
                    </div>
                  ))}
                  {reportSnapshots.length === 0 ? (
                    <p className="rounded-md border border-dashed p-3 text-muted-foreground">
                      共有レポートはまだありません。対象期間を指定してスナップショットを作成してください。
                    </p>
                  ) : null}
                </CardContent>
              </Card>
            ) : null}

            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-5">
              {monthlyKpis.map((item) => (
                <Card className="rounded-md" key={item.label}>
                  <CardContent className="p-4">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="text-sm text-muted-foreground">{item.label}</p>
                        <p className="mt-1 text-xl font-semibold">{item.value}</p>
                      </div>
                      <ReportToneBadge
                        label={item.tone === "risk" ? "要確認" : item.tone === "watch" ? "注意" : item.tone === "good" ? "良好" : "集計"}
                        tone={item.tone}
                      />
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>

            <div className="grid gap-4 lg:grid-cols-2">
              <Card className="rounded-md">
                <CardHeader>
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <CardTitle>経営向けサマリー</CardTitle>
                      <CardDescription>効果と運用課題を一枚で説明するための要点</CardDescription>
                    </div>
                    <ReportToneBadge label={estimatedCostSaved > 0 ? "効果あり" : "ログ待ち"} tone={estimatedCostSaved > 0 ? "good" : "neutral"} />
                  </div>
                </CardHeader>
                <CardContent className="space-y-4 text-sm">
                  <div className="grid gap-3 sm:grid-cols-3">
                    <div className="rounded-md border bg-background p-3">
                      <p className="text-muted-foreground">総削減時間</p>
                      <p className="mt-1 text-lg font-semibold">{formatSavedTime(monthlyMinutesSaved)}</p>
                    </div>
                    <div className="rounded-md border bg-background p-3">
                      <p className="text-muted-foreground">推定削減コスト</p>
                      <p className="mt-1 text-lg font-semibold">{formatCurrency(estimatedCostSaved)}</p>
                    </div>
                    <div className="rounded-md border bg-background p-3">
                      <p className="text-muted-foreground">研修完了率</p>
                      <p className="mt-1 text-lg font-semibold">{trainingRate}%</p>
                    </div>
                  </div>
                  <p className="leading-6 text-muted-foreground">
                    今月は {monthlyLogs.length}件のAI利用ログから {formatSavedTime(monthlyMinutesSaved)} の削減を確認しました。
                    平均品質スコアは {monthlyQuality}/5、広告表現チェックは {monthlyCreativeReviews.length}件です。
                  </p>
                  {topWorkType ? (
                    <div className="rounded-md border bg-background p-3">
                      <p className="font-medium">削減効果が大きい業務</p>
                      <p className="mt-1 text-muted-foreground">
                        {topWorkType[0]} が {formatSavedTime(topWorkType[1])} で最多です。標準テンプレート化の候補として説明できます。
                      </p>
                    </div>
                  ) : (
                    <div className="rounded-md border border-dashed bg-muted/20 p-3">
                      <p className="font-medium">指定期間の利用ログはありません</p>
                      <p className="mt-1 text-muted-foreground">承認済み申請から利用ログを作成すると、削減時間とコスト換算が反映されます。</p>
                    </div>
                  )}
                </CardContent>
              </Card>

              <Card className="rounded-md">
                <CardHeader>
                  <CardTitle>リスク集計</CardTitle>
                  <CardDescription>監視ではなく、申請・利用ログ・広告表現チェックの記録から集計</CardDescription>
                </CardHeader>
                <CardContent className="space-y-3">
                  {monthlyRiskSummary.map((item) => (
                    <div className="rounded-md border p-3" key={item.label}>
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <p className="text-sm font-medium">{item.label}</p>
                          <p className="mt-1 text-xs leading-5 text-muted-foreground">{item.note}</p>
                        </div>
                        <div className="flex shrink-0 items-center gap-2">
                          <span className="text-lg font-semibold">{item.value}件</span>
                          <ReportToneBadge label={item.tone === "risk" ? "高" : item.tone === "watch" ? "注意" : "低"} tone={item.tone} />
                        </div>
                      </div>
                    </div>
                  ))}
                </CardContent>
              </Card>
            </div>

            <div className="grid gap-4 lg:grid-cols-2">
              <BreakdownTable
                title="業務別削減時間"
                description="広告文案、LP、SNS投稿、バナー、動画台本、媒体審査対応など、業務種別ごとの削減時間"
                rows={monthlyWorkTypeTotals}
                valueLabel="削減時間"
                formatValue={formatSavedTime}
                emptyTitle="指定期間の利用ログはありません"
                emptyDescription="期間を変更するか、承認済み申請から利用ログを作成すると月次集計に反映されます。"
              />
              <BreakdownTable
                title="AIツール別利用件数"
                description="ChatGPT、画像生成、議事録、広告運用支援など、利用ツール別の件数"
                rows={monthlyToolTotals}
                valueLabel="利用件数"
                formatValue={(value) => `${value}件`}
                emptyTitle="AIツール別の利用ログはありません"
                emptyDescription="利用ログでAIツールを選択すると、ツール別の活用状況を説明できます。"
              />
              <BreakdownTable
                title="プロンプトテンプレート別利用件数"
                description="広告文案、LP構成、SNS投稿、月次レポートコメントなど、標準化対象の把握に使います。"
                rows={monthlyTemplateTotals}
                valueLabel="利用件数"
                formatValue={(value) => `${value}件`}
                emptyTitle="テンプレート利用ログはありません"
                emptyDescription="利用ログでテンプレートを紐づけると、標準化すべきテンプレートが見えます。"
              />
              <BreakdownTable
                title="クライアント別利用件数"
                description="クライアント確認、未公開キャンペーン情報、肖像権・著作権の扱いを説明するための集計"
                rows={monthlyClientTotals}
                valueLabel="利用件数"
                formatValue={(value) => `${value}件`}
                emptyTitle="クライアント別の利用ログはありません"
                emptyDescription="案件に紐づけた利用ログを作成すると、クライアント別の活用量を確認できます。"
              />
            </div>

            <Card className="rounded-md">
              <CardHeader>
                <CardTitle>今月の改善提案</CardTitle>
                <CardDescription>ログ件数、リスク、人間レビュー、研修完了率、業務別削減時間から自動表示</CardDescription>
              </CardHeader>
              <CardContent className="grid gap-2 md:grid-cols-2">
                {visibleImprovementSuggestions.map((suggestion) => (
                  <div className="rounded-md border p-3 text-sm" key={String(suggestion)}>
                    <div className="flex gap-2">
                      <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden="true" />
                      <p>{suggestion}</p>
                    </div>
                  </div>
                ))}
              </CardContent>
            </Card>

            <Card className="rounded-md border-dashed">
              <CardContent className="p-4 text-sm text-muted-foreground">
                広告表現チェックのリスク集計は補助的な検出結果です。本機能は法的判断を行うものではありません。最終判断は専門担当者が行ってください。
              </CardContent>
            </Card>
          </Panel>
        ) : null}

        <Panel
          id="diagnosis"
          title="AI活用診断"
          description="ルール整備、業務活用度、教育定着などをスコア化し、導入ロードマップの起点にします。"
          icon={<ShieldCheck className="size-4" aria-hidden="true" />}
        >
          {isAdmin ? (
            <Card className="rounded-md">
              <CardHeader>
                <CardTitle>AI活用診断を実施</CardTitle>
                <CardDescription>
                  12問の選択式質問に回答すると、AI活用成熟度スコアとAI運用リスクスコアを自動算出します。
                </CardDescription>
              </CardHeader>
              <CardContent>
                <form action={createAssessment} className="grid gap-3 md:grid-cols-2">
                  {diagnosisQuestions.map((question, index) => (
                    <Field key={question.id} label={`${index + 1}. ${question.label}`}>
                      <Select name={question.id}>
                        {question.options.map(([value, label]) => (
                          <option key={value} value={value}>
                            {label}
                          </option>
                        ))}
                      </Select>
                    </Field>
                  ))}
                  <Button className="md:col-span-2" type="submit">
                    <Plus className="size-4" />
                    自動診断を保存
                  </Button>
                </form>
              </CardContent>
            </Card>
          ) : null}
          <div className="grid gap-3 md:grid-cols-3">
            {assessments.map((assessment) => (
              <Card className="rounded-md" key={assessment.id}>
                <CardHeader>
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <CardTitle className="text-base">{assessment.category}</CardTitle>
                      <CardDescription>{formatDate(assessment.createdAt)}</CardDescription>
                    </div>
                    {isAdmin ? <DeleteButton kind="assessment" id={assessment.id} /> : null}
                  </div>
                </CardHeader>
                <CardContent className="space-y-3 text-sm">
                  <div className="grid grid-cols-2 gap-2">
                    <div className="rounded-md border p-3">
                      <p className="text-xs text-muted-foreground">AI活用成熟度</p>
                      <p className="text-xl font-semibold">{assessment.adoptionScore || assessment.score}</p>
                    </div>
                    <div className="rounded-md border p-3">
                      <p className="text-xs text-muted-foreground">AI運用リスク</p>
                      <p className="text-xl font-semibold">{assessment.riskScore}</p>
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <Badge variant="secondary">{assessment.judgement || assessment.note}</Badge>
                    <Badge variant={assessment.riskLevel === "高リスク" ? "destructive" : "secondary"}>
                      {assessment.riskLevel || "リスク未算出"}
                    </Badge>
                  </div>
                  <p className="text-muted-foreground">{assessment.recommendation}</p>
                  {assessment.priorityActions ? (
                    <div className="rounded-md bg-muted p-3">
                      <p className="mb-1 font-medium">優先対応項目</p>
                      <ul className="space-y-1 text-xs text-muted-foreground">
                        {assessment.priorityActions.split("\n").map((action) => (
                          <li key={action}>・{action}</li>
                        ))}
                      </ul>
                    </div>
                  ) : null}
                  {(() => {
                    const recommendations = buildDiagnosisRecommendations(
                      assessment.answers,
                      assessment.adoptionScore || assessment.score,
                    );

                    return (
                      <details className="rounded-md border p-3">
                        <summary className="cursor-pointer font-medium">推奨項目を確認</summary>
                        <div className="mt-3 grid gap-3">
                          {[
                            ["推奨社内ルール", recommendations.rules],
                            ["推奨研修", recommendations.trainings],
                            ["推奨プロンプトテンプレート", recommendations.templates],
                            ["推奨ロードマップ項目", recommendations.roadmapItems],
                          ].map(([title, items]) => (
                            <div key={String(title)}>
                              <p className="text-xs font-semibold">{String(title)}</p>
                              <ul className="mt-1 space-y-1 text-xs text-muted-foreground">
                                {(items as string[]).map((item) => (
                                  <li key={item}>・{item}</li>
                                ))}
                              </ul>
                            </div>
                          ))}
                        </div>
                      </details>
                    );
                  })()}
                  {isAdmin ? (
                    <div className="space-y-2">
                      <form action={createRoadmapFromAssessment}>
                        <input type="hidden" name="assessmentId" value={assessment.id} />
                        <Button size="sm" type="submit" variant="outline">
                          <GanttChartSquare className="size-4" aria-hidden="true" />
                          この診断結果からロードマップを作成
                        </Button>
                      </form>
                      <p className="text-xs text-muted-foreground">
                        スコアは回答から自動算出されます。再診断する場合は上の質問フォームを送信してください。
                      </p>
                    </div>
                  ) : null}
                </CardContent>
              </Card>
            ))}
            {assessments.length === 0 ? (
              <EmptyState
                actionHref={isAdmin ? "#diagnosis" : undefined}
                actionLabel={isAdmin ? "診断を実施" : undefined}
                className="md:col-span-3"
                title="診断履歴はまだありません"
                description="AI活用診断を実施すると、成熟度・運用リスク・優先対応項目がここに保存されます。"
              />
            ) : null}
          </div>
        </Panel>

        <Panel
          id="workflows"
          title="業務棚卸し"
          description="生成AIで効率化しやすい広告会社の反復業務と、法務・権利・クライアント確認リスクを並べます。"
          icon={<ListChecks className="size-4" aria-hidden="true" />}
        >
          {isAdmin ? (
            <Card className="rounded-md">
              <CardHeader><CardTitle>業務を追加</CardTitle></CardHeader>
              <CardContent>
                <form action={createWorkflow} className="grid gap-3 md:grid-cols-3">
                  <Field label="部署"><TextInput name="department" /></Field>
                  <Field label="業務名"><TextInput name="taskName" /></Field>
                  <Field label="優先度"><TextInput name="priority" defaultValue="高" /></Field>
                  <Field label="月間時間"><TextInput name="currentHours" type="number" defaultValue={10} /></Field>
                  <Field label="月間件数"><TextInput name="monthlyVolume" type="number" defaultValue={10} /></Field>
                  <Field label="案件文脈"><TextInput name="campaignContext" /></Field>
                  <Field label="AI活用余地"><TextArea name="aiOpportunity" /></Field>
                  <Field label="リスク"><TextArea name="riskNotes" /></Field>
                  <Button className="md:col-span-3" type="submit"><Plus className="size-4" />追加</Button>
                </form>
              </CardContent>
            </Card>
          ) : null}
          <div className="grid gap-3 lg:grid-cols-3">
            {workflows.map((workflow) => (
              <Card className="rounded-md" key={workflow.id}>
                <CardHeader>
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <CardTitle className="text-base">{workflow.taskName}</CardTitle>
                      <CardDescription>{workflow.department} / 優先度 {workflow.priority}</CardDescription>
                    </div>
                    {isAdmin ? <DeleteButton kind="workflow" id={workflow.id} /> : null}
                  </div>
                </CardHeader>
                <CardContent className="space-y-2 text-sm">
                  <p>{workflow.campaignContext}</p>
                  <p className="text-muted-foreground">{workflow.aiOpportunity}</p>
                  <p className="rounded-md bg-muted p-2 text-xs">{workflow.riskNotes}</p>
                  {isAdmin ? (
                    <details className="rounded-md border p-3">
                      <summary className="cursor-pointer text-sm font-medium">編集</summary>
                      <form action={updateWorkflow} className="mt-3 grid gap-3">
                        <input type="hidden" name="id" value={workflow.id} />
                        <Field label="部署"><TextInput name="department" defaultValue={workflow.department} /></Field>
                        <Field label="業務名"><TextInput name="taskName" defaultValue={workflow.taskName} /></Field>
                        <Field label="案件文脈"><TextInput name="campaignContext" defaultValue={workflow.campaignContext} /></Field>
                        <Field label="月間時間"><TextInput name="currentHours" type="number" defaultValue={workflow.currentHours} /></Field>
                        <Field label="月間件数"><TextInput name="monthlyVolume" type="number" defaultValue={workflow.monthlyVolume} /></Field>
                        <Field label="活用余地"><TextArea name="aiOpportunity" defaultValue={workflow.aiOpportunity} /></Field>
                        <Field label="リスク"><TextArea name="riskNotes" defaultValue={workflow.riskNotes} /></Field>
                        <Field label="優先度"><TextInput name="priority" defaultValue={workflow.priority} /></Field>
                        <Button size="sm" type="submit">保存</Button>
                      </form>
                    </details>
                  ) : null}
                </CardContent>
              </Card>
            ))}
            {workflows.length === 0 ? (
              <EmptyState
                className="lg:col-span-3"
                title="業務棚卸しはまだ登録されていません"
                description="広告文案、LP、SNS投稿、レポートコメントなど、AIで効率化したい反復業務から登録します。"
              />
            ) : null}
          </div>
        </Panel>

        <Panel
          id="roadmap"
          title="AI導入ロードマップ"
          description="ルール整備、テンプレート展開、研修、効果測定までをフェーズ管理します。"
          icon={<GanttChartSquare className="size-4" aria-hidden="true" />}
        >
          {isAdmin ? (
            <Card className="rounded-md">
              <CardHeader><CardTitle>ロードマップを追加</CardTitle></CardHeader>
              <CardContent>
                <form action={createRoadmapItem} className="grid gap-3 md:grid-cols-3">
                  <Field label="タイトル"><TextInput name="title" /></Field>
                  <Field label="フェーズ"><TextInput name="phase" defaultValue="Phase 1" /></Field>
                  <Field label="担当"><TextInput name="owner" /></Field>
                  <Field label="期限"><TextInput name="dueDate" type="date" required={false} /></Field>
                  <Field label="ステータス"><Select name="status" defaultValue="PLANNED"><option value="PLANNED">計画中</option><option value="IN_PROGRESS">進行中</option><option value="DONE">完了</option></Select></Field>
                  <Field label="期待効果"><TextInput name="impact" /></Field>
                  <Button className="md:col-span-3" type="submit"><Plus className="size-4" />追加</Button>
                </form>
              </CardContent>
            </Card>
          ) : null}
          <div className="grid gap-3 md:grid-cols-3">
            {roadmap.map((item) => (
              <Card className="rounded-md" key={item.id}>
                <CardHeader>
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <StatusBadge value={item.status} />
                      <CardTitle className="mt-2 text-base">{item.title}</CardTitle>
                      <CardDescription>{item.phase} / {item.owner} / {formatDate(item.dueDate)}</CardDescription>
                    </div>
                    {isAdmin ? <DeleteButton kind="roadmap" id={item.id} /> : null}
                  </div>
                </CardHeader>
                <CardContent className="space-y-3 text-sm">
                  <p>{item.impact}</p>
                  {isAdmin ? (
                    <details className="rounded-md border p-3">
                      <summary className="cursor-pointer font-medium">編集</summary>
                      <form action={updateRoadmapItem} className="mt-3 grid gap-3">
                        <input type="hidden" name="id" value={item.id} />
                        <Field label="タイトル"><TextInput name="title" defaultValue={item.title} /></Field>
                        <Field label="フェーズ"><TextInput name="phase" defaultValue={item.phase} /></Field>
                        <Field label="担当"><TextInput name="owner" defaultValue={item.owner} /></Field>
                        <Field label="期限"><TextInput name="dueDate" type="date" defaultValue={dateInput(item.dueDate)} required={false} /></Field>
                        <Field label="ステータス"><Select name="status" defaultValue={item.status}><option value="PLANNED">計画中</option><option value="IN_PROGRESS">進行中</option><option value="DONE">完了</option></Select></Field>
                        <Field label="期待効果"><TextInput name="impact" defaultValue={item.impact} /></Field>
                        <Button size="sm" type="submit">保存</Button>
                      </form>
                    </details>
                  ) : null}
                </CardContent>
              </Card>
            ))}
            {roadmap.length === 0 ? (
              <EmptyState
                actionHref={latestAssessment ? "#diagnosis-report" : "#diagnosis"}
                actionLabel={latestAssessment ? "診断レポートへ" : "診断を実施"}
                className="md:col-span-3"
                title="ロードマップはまだありません"
                description="診断結果から自動作成するか、ルール整備・研修・テンプレート展開などのタスクを手動で追加します。"
              />
            ) : null}
          </div>
        </Panel>

        <Panel
          id="tools"
          title="AIツール台帳"
          description="ChatGPT、Claude、Gemini、画像生成AIなどの用途、承認状態、利用条件を管理します。"
          icon={<Library className="size-4" aria-hidden="true" />}
        >
          {isAdmin ? (
            <Card className="rounded-md">
              <CardHeader><CardTitle>ツールを追加</CardTitle></CardHeader>
              <CardContent>
                <form action={createTool} className="grid gap-3 md:grid-cols-3">
                  <Field label="ツール名"><TextInput name="name" /></Field>
                  <Field label="ベンダー"><TextInput name="vendor" /></Field>
                  <Field label="カテゴリ"><TextInput name="category" /></Field>
                  <Field label="リスク"><Select name="riskLevel" defaultValue="MEDIUM"><option value="LOW">低</option><option value="MEDIUM">中</option><option value="HIGH">高</option></Select></Field>
                  <label className="flex items-center gap-2 pt-6 text-sm font-medium"><input name="approved" type="checkbox" />承認済み</label>
                  <Field label="用途"><TextArea name="useCases" /></Field>
                  <Field label="利用条件"><TextArea name="conditions" /></Field>
                  <Button className="md:col-span-3" type="submit"><Plus className="size-4" />追加</Button>
                </form>
              </CardContent>
            </Card>
          ) : null}
          <div className="grid gap-3 md:grid-cols-3">
            {tools.map((tool) => (
              <Card className="rounded-md" key={tool.id}>
                <CardHeader>
                  <div className="flex items-start justify-between gap-2">
                    <div className="space-y-2">
                      <CardTitle className="text-base">{tool.name}</CardTitle>
                      <div className="flex flex-wrap gap-2">
                        <Badge variant={tool.approved ? "default" : "secondary"}>{tool.approved ? "承認済み" : "未承認"}</Badge>
                        <StatusBadge value={tool.riskLevel} />
                      </div>
                      <CardDescription>{tool.vendor} / {tool.category}</CardDescription>
                    </div>
                    {isAdmin ? <DeleteButton kind="tool" id={tool.id} /> : null}
                  </div>
                </CardHeader>
                <CardContent className="space-y-2 text-sm">
                  <p>{tool.useCases}</p>
                  <p className="rounded-md bg-muted p-2 text-xs">{tool.conditions}</p>
                  {isAdmin ? (
                    <details className="rounded-md border p-3">
                      <summary className="cursor-pointer font-medium">編集</summary>
                      <form action={updateTool} className="mt-3 grid gap-3">
                        <input type="hidden" name="id" value={tool.id} />
                        <Field label="ツール名"><TextInput name="name" defaultValue={tool.name} /></Field>
                        <Field label="ベンダー"><TextInput name="vendor" defaultValue={tool.vendor} /></Field>
                        <Field label="カテゴリ"><TextInput name="category" defaultValue={tool.category} /></Field>
                        <Field label="リスク"><Select name="riskLevel" defaultValue={tool.riskLevel}><option value="LOW">低</option><option value="MEDIUM">中</option><option value="HIGH">高</option></Select></Field>
                        <label className="flex items-center gap-2 text-sm font-medium"><input name="approved" defaultChecked={tool.approved} type="checkbox" />承認済み</label>
                        <Field label="用途"><TextArea name="useCases" defaultValue={tool.useCases} /></Field>
                        <Field label="利用条件"><TextArea name="conditions" defaultValue={tool.conditions} /></Field>
                        <Button size="sm" type="submit">保存</Button>
                      </form>
                    </details>
                  ) : null}
                </CardContent>
              </Card>
            ))}
            {tools.length === 0 ? (
              <EmptyState
                className="md:col-span-3"
                title="AIツールはまだ登録されていません"
                description="ChatGPT、Claude、Gemini、画像生成AIなど、利用可否と条件を明確にしたいツールを登録します。"
              />
            ) : null}
          </div>
        </Panel>

        <Panel
          id="rules"
          title="社内AI利用ルール"
          description="未公開キャンペーン情報、薬機法、景表法、著作権、肖像権、クライアント確認のルールを共有します。"
          icon={<ShieldCheck className="size-4" aria-hidden="true" />}
        >
          {isAdmin ? (
            <Card className="rounded-md">
              <CardHeader><CardTitle>ルールを追加</CardTitle></CardHeader>
              <CardContent>
                <form action={createPolicyRule} className="grid gap-3 md:grid-cols-3">
                  <Field label="タイトル"><TextInput name="title" /></Field>
                  <Field label="カテゴリ"><TextInput name="category" /></Field>
                  <Field label="重要度"><Select name="severity" defaultValue="MEDIUM"><option value="LOW">低</option><option value="MEDIUM">中</option><option value="HIGH">高</option></Select></Field>
                  <Field label="本文"><TextArea name="body" /></Field>
                  <Button className="md:col-span-3" type="submit"><Plus className="size-4" />追加</Button>
                </form>
              </CardContent>
            </Card>
          ) : null}
          <div className="grid gap-3 md:grid-cols-3">
            {policies.map((policy) => (
              <Card className="rounded-md" key={policy.id}>
                <CardHeader>
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <StatusBadge value={policy.severity} />
                      <CardTitle className="mt-2 text-base">{policy.title}</CardTitle>
                      <CardDescription>{policy.category}</CardDescription>
                    </div>
                    {isAdmin ? <DeleteButton kind="policy" id={policy.id} /> : null}
                  </div>
                </CardHeader>
                <CardContent className="space-y-3 text-sm">
                  <p>{policy.body}</p>
                  {isAdmin ? (
                    <details className="rounded-md border p-3">
                      <summary className="cursor-pointer font-medium">編集</summary>
                      <form action={updatePolicyRule} className="mt-3 grid gap-3">
                        <input type="hidden" name="id" value={policy.id} />
                        <Field label="タイトル"><TextInput name="title" defaultValue={policy.title} /></Field>
                        <Field label="カテゴリ"><TextInput name="category" defaultValue={policy.category} /></Field>
                        <Field label="重要度"><Select name="severity" defaultValue={policy.severity}><option value="LOW">低</option><option value="MEDIUM">中</option><option value="HIGH">高</option></Select></Field>
                        <Field label="本文"><TextArea name="body" defaultValue={policy.body} /></Field>
                        <Button size="sm" type="submit">保存</Button>
                      </form>
                    </details>
                  ) : null}
                </CardContent>
              </Card>
            ))}
            {policies.length === 0 ? (
              <EmptyState
                className="md:col-span-3"
                title="社内AI利用ルールはまだありません"
                description="未公開キャンペーン情報、薬機法・景表法、著作権・肖像権、クライアント確認のルールから整備します。"
              />
            ) : null}
          </div>
        </Panel>

        <Panel
          id="clients"
          title="クライアント/案件管理"
          description="クライアント条件、未公開情報、案件メモをAI利用申請と利用ログへ紐づけます。"
          icon={<Users className="size-4" aria-hidden="true" />}
        >
          {isAdmin ? (
            <div className="grid gap-4 lg:grid-cols-2">
              <Card className="rounded-md">
                <CardHeader><CardTitle>クライアントを追加</CardTitle></CardHeader>
                <CardContent>
                  <form action={createClient} className="grid gap-3">
                    <Field label="社名"><TextInput name="name" /></Field>
                    <Field label="業種"><TextInput name="industry" /></Field>
                    <Field label="確認事項"><TextArea name="notes" /></Field>
                    <Button type="submit"><Plus className="size-4" />追加</Button>
                  </form>
                </CardContent>
              </Card>
              <Card className="rounded-md">
                <CardHeader><CardTitle>案件を追加</CardTitle></CardHeader>
                <CardContent>
                  <form action={createProject} className="grid gap-3">
                    <Field label="クライアント"><Select name="clientId">{clients.map((client) => <option key={client.id} value={client.id}>{client.name}</option>)}</Select></Field>
                    <Field label="案件名"><TextInput name="name" /></Field>
                    <Field label="ステータス"><TextInput name="status" defaultValue="進行中" /></Field>
                    <Field label="開始日"><TextInput name="startsOn" type="date" required={false} /></Field>
                    <Field label="終了日"><TextInput name="endsOn" type="date" required={false} /></Field>
                    <Field label="未公開情報"><TextArea name="confidentialInfo" /></Field>
                    <Field label="メモ"><TextArea name="notes" /></Field>
                    <Button type="submit"><Plus className="size-4" />追加</Button>
                  </form>
                </CardContent>
              </Card>
            </div>
          ) : null}
          <div className="grid gap-3 lg:grid-cols-2">
            {projects.map((project) => (
              <Card className="rounded-md" key={project.id}>
                <CardHeader>
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <CardTitle className="text-base">{project.name}</CardTitle>
                      <CardDescription>{project.client.name} / {project.status}</CardDescription>
                    </div>
                    {isAdmin ? <DeleteButton kind="project" id={project.id} /> : null}
                  </div>
                </CardHeader>
                <CardContent className="space-y-2 text-sm">
                  <p><span className="text-muted-foreground">未公開情報:</span> {project.confidentialInfo}</p>
                  <p>{project.notes}</p>
                  {isAdmin ? (
                    <details className="rounded-md border p-3">
                      <summary className="cursor-pointer font-medium">案件編集</summary>
                      <form action={updateProject} className="mt-3 grid gap-3">
                        <input type="hidden" name="id" value={project.id} />
                        <Field label="クライアント"><Select name="clientId" defaultValue={project.clientId}>{clients.map((client) => <option key={client.id} value={client.id}>{client.name}</option>)}</Select></Field>
                        <Field label="案件名"><TextInput name="name" defaultValue={project.name} /></Field>
                        <Field label="ステータス"><TextInput name="status" defaultValue={project.status} /></Field>
                        <Field label="開始日"><TextInput name="startsOn" type="date" defaultValue={dateInput(project.startsOn)} required={false} /></Field>
                        <Field label="終了日"><TextInput name="endsOn" type="date" defaultValue={dateInput(project.endsOn)} required={false} /></Field>
                        <Field label="未公開情報"><TextArea name="confidentialInfo" defaultValue={project.confidentialInfo} /></Field>
                        <Field label="メモ"><TextArea name="notes" defaultValue={project.notes} /></Field>
                        <Button size="sm" type="submit">保存</Button>
                      </form>
                    </details>
                  ) : null}
                </CardContent>
              </Card>
            ))}
            {clients.map((client) => (
              <Card className="rounded-md" key={client.id}>
                <CardHeader>
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <CardTitle className="text-base">{client.name}</CardTitle>
                      <CardDescription>{client.industry} / 案件 {client.projects.length}件</CardDescription>
                    </div>
                    {isAdmin ? <DeleteButton kind="client" id={client.id} /> : null}
                  </div>
                </CardHeader>
                <CardContent className="space-y-3 text-sm">
                  <p>{client.notes}</p>
                  {isAdmin ? (
                    <details className="rounded-md border p-3">
                      <summary className="cursor-pointer font-medium">クライアント編集</summary>
                      <form action={updateClient} className="mt-3 grid gap-3">
                        <input type="hidden" name="id" value={client.id} />
                        <Field label="社名"><TextInput name="name" defaultValue={client.name} /></Field>
                        <Field label="業種"><TextInput name="industry" defaultValue={client.industry} /></Field>
                        <Field label="確認事項"><TextArea name="notes" defaultValue={client.notes} /></Field>
                        <Button size="sm" type="submit">保存</Button>
                      </form>
                    </details>
                  ) : null}
                </CardContent>
              </Card>
            ))}
            {projects.length === 0 && clients.length === 0 ? (
              <EmptyState
                className="lg:col-span-2"
                title="クライアントと案件はまだ登録されていません"
                description="AI利用申請やログの文脈が分かるよう、まずクライアント条件と案件メモを登録します。"
              />
            ) : null}
          </div>
        </Panel>

        {isAdmin ? (
          <Panel
            id="marketplace"
            title="テンプレート資産マーケットプレイス"
            description="プロンプト、社内ルール、研修、ロードマップを広告会社向けの再利用資産として管理します。公開済み資産は既存機能へ展開できます。"
            icon={<Library className="size-4" aria-hidden="true" />}
          >
            <div className="grid gap-3 lg:grid-cols-[0.9fr_1.5fr]">
              <Card className="rounded-md">
                <CardHeader>
                  <CardTitle>資産を追加</CardTitle>
                  <CardDescription>
                    業務別・業界別テンプレートを資産として登録します。外部販売や決済は未接続です。
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  <form action={createMarketplaceAsset} className="grid gap-3">
                    <Field label="資産種別">
                      <Select name="assetType" defaultValue="prompt_template">
                        <option value="prompt_template">プロンプトテンプレート</option>
                        <option value="policy_rule">社内AI利用ルール</option>
                        <option value="training_course">研修コンテンツ</option>
                        <option value="roadmap_item">ロードマップ項目</option>
                        <option value="checklist">チェックリスト</option>
                      </Select>
                    </Field>
                    <Field label="タイトル">
                      <TextInput name="title" defaultValue="媒体別広告文案テンプレート" />
                    </Field>
                    <div className="grid gap-3 sm:grid-cols-2">
                      <Field label="カテゴリ">
                        <TextInput name="category" defaultValue="広告文案" />
                      </Field>
                      <Field label="対象業界">
                        <TextInput name="targetIndustry" defaultValue="広告会社" />
                      </Field>
                    </div>
                    <div className="grid gap-3 sm:grid-cols-2">
                      <Field label="公開状態">
                        <Select name="status" defaultValue="draft">
                          <option value="draft">下書き</option>
                          <option value="published">公開中</option>
                          <option value="archived">アーカイブ</option>
                        </Select>
                      </Field>
                      <Field label="価格区分">
                        <Select name="priceTier" defaultValue="included">
                          <option value="included">標準</option>
                          <option value="paid">有料</option>
                          <option value="enterprise">個別</option>
                        </Select>
                      </Field>
                    </div>
                    <Field label="概要">
                      <TextArea
                        name="summary"
                        defaultValue="広告媒体別に、訴求軸、根拠、NG表現、クライアント確認観点を整理するテンプレートです。"
                      />
                    </Field>
                    <Field label="本文">
                      <TextArea
                        name="content"
                        defaultValue="目的、ターゲット、媒体、訴求軸、禁止表現、確認事項をもとに広告文案を作成してください。断定表現や法的判断は避け、確認推奨として示してください。"
                      />
                    </Field>
                    <Field label="利用ガイド" optional>
                      <TextArea
                        name="usageGuide"
                        required={false}
                        defaultValue="クライアント未公開情報や個人情報は入力しないでください。出力は人間レビュー後に利用します。"
                      />
                    </Field>
                    <Field label="タグ" optional>
                      <TextInput name="tags" required={false} defaultValue="広告文案,SNS,LP,媒体審査" />
                    </Field>
                    <input type="hidden" name="sourceType" value="" />
                    <input type="hidden" name="sourceId" value="" />
                    <Button type="submit">
                      <Plus className="size-4" />
                      資産を追加
                    </Button>
                  </form>
                </CardContent>
              </Card>

              <div className="grid gap-3">
                {marketplaceAssets.map((asset) => (
                  <Card className="rounded-md" key={asset.id}>
                    <CardHeader>
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="space-y-2">
                          <div className="flex flex-wrap gap-2">
                            <Badge variant={asset.status === "published" ? "default" : "secondary"}>
                              {marketplaceStatusLabel(asset.status)}
                            </Badge>
                            <Badge variant="outline">{marketplaceAssetTypeLabel(asset.assetType)}</Badge>
                            <Badge variant="secondary">{marketplacePriceTierLabel(asset.priceTier)}</Badge>
                          </div>
                          <CardTitle className="text-base">{asset.title}</CardTitle>
                          <CardDescription>
                            {asset.category} / {asset.targetIndustry} / 作成者: {asset.createdBy?.name ?? "不明"}
                          </CardDescription>
                        </div>
                        <div className="flex shrink-0 gap-2">
                          {asset.status === "published" && ["prompt_template", "policy_rule", "training_course", "roadmap_item"].includes(asset.assetType) ? (
                            <form action={installMarketplaceAsset}>
                              <input type="hidden" name="id" value={asset.id} />
                              <Button size="sm" type="submit" variant="outline">
                                展開
                              </Button>
                            </form>
                          ) : null}
                          <DeleteButton kind="marketplace_asset" id={asset.id} />
                        </div>
                      </div>
                    </CardHeader>
                    <CardContent className="space-y-3 text-sm">
                      <p>{asset.summary}</p>
                      <pre className="whitespace-pre-wrap rounded-md bg-muted p-3 font-sans text-xs leading-5">
                        {asset.content}
                      </pre>
                      {asset.usageGuide ? (
                        <p className="rounded-md border p-3 text-xs text-muted-foreground">{asset.usageGuide}</p>
                      ) : null}
                      <div className="flex flex-wrap gap-2">
                        {asset.tags
                          .split(",")
                          .map((tag) => tag.trim())
                          .filter(Boolean)
                          .map((tag) => (
                            <Badge key={tag} variant="outline">
                              {tag}
                            </Badge>
                          ))}
                      </div>
                      <details className="rounded-md border p-3">
                        <summary className="cursor-pointer font-medium">資産を編集</summary>
                        <form action={updateMarketplaceAsset} className="mt-3 grid gap-3 md:grid-cols-2">
                          <input type="hidden" name="id" value={asset.id} />
                          <Field label="資産種別">
                            <Select name="assetType" defaultValue={asset.assetType}>
                              <option value="prompt_template">プロンプトテンプレート</option>
                              <option value="policy_rule">社内AI利用ルール</option>
                              <option value="training_course">研修コンテンツ</option>
                              <option value="roadmap_item">ロードマップ項目</option>
                              <option value="checklist">チェックリスト</option>
                            </Select>
                          </Field>
                          <Field label="タイトル">
                            <TextInput name="title" defaultValue={asset.title} />
                          </Field>
                          <Field label="カテゴリ">
                            <TextInput name="category" defaultValue={asset.category} />
                          </Field>
                          <Field label="対象業界">
                            <TextInput name="targetIndustry" defaultValue={asset.targetIndustry} />
                          </Field>
                          <Field label="公開状態">
                            <Select name="status" defaultValue={asset.status}>
                              <option value="draft">下書き</option>
                              <option value="published">公開中</option>
                              <option value="archived">アーカイブ</option>
                            </Select>
                          </Field>
                          <Field label="価格区分">
                            <Select name="priceTier" defaultValue={asset.priceTier}>
                              <option value="included">標準</option>
                              <option value="paid">有料</option>
                              <option value="enterprise">個別</option>
                            </Select>
                          </Field>
                          <Field label="概要">
                            <TextArea name="summary" defaultValue={asset.summary} />
                          </Field>
                          <Field label="本文">
                            <TextArea name="content" defaultValue={asset.content} />
                          </Field>
                          <Field label="利用ガイド" optional>
                            <TextArea name="usageGuide" required={false} defaultValue={asset.usageGuide} />
                          </Field>
                          <Field label="タグ" optional>
                            <TextInput name="tags" required={false} defaultValue={asset.tags} />
                          </Field>
                          <input type="hidden" name="sourceType" value={asset.sourceType ?? ""} />
                          <input type="hidden" name="sourceId" value={asset.sourceId ?? ""} />
                          <Button className="md:col-span-2" size="sm" type="submit">
                            保存
                          </Button>
                        </form>
                      </details>
                    </CardContent>
                  </Card>
                ))}
                {marketplaceAssets.length === 0 ? (
                  <EmptyState
                    title="マーケットプレイス資産はまだありません"
                    description="プロンプトテンプレート、社内ルール、研修、ロードマップを資産として登録し、広告会社向けテンプレートを蓄積してください。"
                  />
                ) : null}
              </div>
            </div>
          </Panel>
        ) : null}

        <Panel
          id="templates"
          title="プロンプトテンプレート管理"
          description="広告文案、LP、SNS投稿、バナー、動画台本、媒体審査など業務別テンプレートを共有します。"
          icon={<FileText className="size-4" aria-hidden="true" />}
        >
          {isAdmin ? (
            <Card className="rounded-md">
              <CardHeader><CardTitle>テンプレートを追加</CardTitle></CardHeader>
              <CardContent>
                <form action={createTemplate} className="grid gap-3 md:grid-cols-2">
                  <Field label="タイトル"><TextInput name="title" /></Field>
                  <Field label="業務"><TextInput name="workflow" defaultValue="広告文案" /></Field>
                  <Field label="カテゴリ"><TextInput name="category" /></Field>
                  <Field label="オーナー"><TextInput name="owner" defaultValue="AI推進室" /></Field>
                  <Field label="プロンプト本文"><TextArea name="body" /></Field>
                  <Field label="注意事項"><TextArea name="caution" /></Field>
                  <Button className="md:col-span-2" type="submit"><Plus className="size-4" />追加</Button>
                </form>
              </CardContent>
            </Card>
          ) : null}
          <div className="grid gap-3 lg:grid-cols-2">
            {templates.map((template) => (
              <Card className="rounded-md" key={template.id}>
                <CardHeader>
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <CardTitle className="text-base">{template.title}</CardTitle>
                      <CardDescription>{template.workflow} / {template.category}</CardDescription>
                    </div>
                    {isAdmin ? <DeleteButton kind="template" id={template.id} /> : null}
                  </div>
                </CardHeader>
                <CardContent className="space-y-3 text-sm">
                  <pre className="whitespace-pre-wrap rounded-md bg-muted p-3 font-sans text-xs leading-5">{template.body}</pre>
                  <p className="text-muted-foreground">{template.caution}</p>
                  {isAdmin ? (
                    <details className="rounded-md border p-3">
                      <summary className="cursor-pointer font-medium">編集</summary>
                      <form action={updateTemplate} className="mt-3 grid gap-3">
                        <input type="hidden" name="id" value={template.id} />
                        <Field label="タイトル"><TextInput name="title" defaultValue={template.title} /></Field>
                        <Field label="業務"><TextInput name="workflow" defaultValue={template.workflow} /></Field>
                        <Field label="カテゴリ"><TextInput name="category" defaultValue={template.category} /></Field>
                        <Field label="オーナー"><TextInput name="owner" defaultValue={template.owner} /></Field>
                        <Field label="本文"><TextArea name="body" defaultValue={template.body} /></Field>
                        <Field label="注意"><TextArea name="caution" defaultValue={template.caution} /></Field>
                        <Button size="sm" type="submit">保存</Button>
                      </form>
                    </details>
                  ) : null}
                </CardContent>
              </Card>
            ))}
            {templates.length === 0 ? (
              <EmptyState
                className="lg:col-span-2"
                title="プロンプトテンプレートはまだありません"
                description="広告文案、LP、SNS投稿、バナー、動画台本など、再利用したい業務別テンプレートを登録します。"
              />
            ) : null}
          </div>
        </Panel>

        <Panel
          id="training"
          title="社員研修/完了管理"
          description="AI安全利用、法務レビュー、権利確認、クライアント情報の取り扱いを研修として管理します。"
          icon={<GraduationCap className="size-4" aria-hidden="true" />}
        >
          {isAdmin ? (
            <Card className="rounded-md">
              <CardHeader><CardTitle>研修を追加</CardTitle></CardHeader>
              <CardContent>
                <form action={createTraining} className="grid gap-3 md:grid-cols-3">
                  <Field label="タイトル"><TextInput name="title" /></Field>
                  <Field label="対象ロール"><Select name="requiredFor" required={false}><option value="">全員</option><option value="OWNER">owner</option><option value="ADMIN">admin</option><option value="MANAGER">manager</option><option value="REVIEWER">reviewer</option><option value="MEMBER">member</option><option value="VIEWER">viewer</option></Select></Field>
                  <Field label="説明"><TextArea name="description" /></Field>
                  <Button className="md:col-span-3" type="submit"><Plus className="size-4" />追加</Button>
                </form>
              </CardContent>
            </Card>
          ) : null}
          <div className="grid gap-3 md:grid-cols-2">
            {trainings.map((training) => {
              const myCompletion = training.completions.find((completion) => completion.userId === user.id);
              return (
                <Card className="rounded-md" key={training.id}>
                  <CardHeader>
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <CardTitle className="text-base">{training.title}</CardTitle>
                        <CardDescription>対象: {training.requiredFor ?? "全員"}</CardDescription>
                      </div>
                      {isAdmin ? <DeleteButton kind="training" id={training.id} /> : null}
                    </div>
                  </CardHeader>
                  <CardContent className="space-y-3 text-sm">
                    <p>{training.description}</p>
                    <form action={updateTrainingCompletion} className="flex flex-wrap items-end gap-2">
                      <input type="hidden" name="courseId" value={training.id} />
                      {isAdmin ? (
                        <Field label="対象者"><Select name="userId">{users.map((targetUser) => <option key={targetUser.id} value={targetUser.id}>{targetUser.name}</option>)}</Select></Field>
                      ) : null}
                      <Field label="ステータス">
                        <Select name="status" defaultValue={myCompletion?.status ?? "NOT_STARTED"}>
                          <option value="NOT_STARTED">未着手</option>
                          <option value="IN_PROGRESS">進行中</option>
                          <option value="COMPLETED">完了</option>
                        </Select>
                      </Field>
                      <Button size="sm" type="submit"><CheckCircle2 className="size-4" />更新</Button>
                    </form>
                    <div className="flex flex-wrap gap-2">
                      {training.completions.map((completion) => (
                        <Badge key={completion.id} variant={completion.status === "COMPLETED" ? "default" : "secondary"}>
                          {completion.user.name}: {completion.status === "COMPLETED" ? "完了" : completion.status === "IN_PROGRESS" ? "進行中" : "未着手"}
                        </Badge>
                      ))}
                    </div>
                    {isAdmin ? (
                      <details className="rounded-md border p-3">
                        <summary className="cursor-pointer font-medium">研修編集</summary>
                        <form action={updateTraining} className="mt-3 grid gap-3">
                          <input type="hidden" name="id" value={training.id} />
                          <Field label="タイトル"><TextInput name="title" defaultValue={training.title} /></Field>
                          <Field label="対象ロール"><Select name="requiredFor" defaultValue={training.requiredFor ?? ""} required={false}><option value="">全員</option><option value="OWNER">owner</option><option value="ADMIN">admin</option><option value="MANAGER">manager</option><option value="REVIEWER">reviewer</option><option value="MEMBER">member</option><option value="VIEWER">viewer</option></Select></Field>
                          <Field label="説明"><TextArea name="description" defaultValue={training.description} /></Field>
                          <Button size="sm" type="submit">保存</Button>
                        </form>
                      </details>
                    ) : null}
                  </CardContent>
                </Card>
              );
            })}
            {trainings.length === 0 ? (
              <EmptyState
                className="md:col-span-2"
                title="研修はまだ公開されていません"
                description="生成AI安全利用、広告表現リスク、クライアント情報の扱いなどの研修を公開すると完了状況を追跡できます。"
              />
            ) : null}
          </div>
        </Panel>

        <Panel
          id="creative-reviews"
          title="広告表現チェック"
          description="広告文、LP、SNS投稿、動画台本、バナー文言のリスク表現をルールベースで確認します。"
          icon={<SearchCheck className="size-4" aria-hidden="true" />}
        >
          <div className="rounded-md border border-yellow-300 bg-yellow-50 p-3 text-sm text-yellow-950">
            <div className="flex gap-2">
              <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
              <p>
                本機能は法的判断を行うものではありません。最終判断は専門担当者が行ってください。
              </p>
            </div>
          </div>
          <Card className="rounded-md">
            <CardHeader>
              <CardTitle>広告表現をチェック</CardTitle>
              <CardDescription>
                キーワードルールに該当する表現を検出し、確認を推奨する理由と修正例を保存します。
              </CardDescription>
            </CardHeader>
            <CardContent>
              <form action={createCreativeReview} className="grid gap-3 md:grid-cols-3">
                <Field label="タイトル" hint="例: 春キャンペーンLP ファーストビュー案"><TextInput name="title" /></Field>
                <Field label="種別">
                  <Select name="contentType" defaultValue="ad_copy">
                    <option value="ad_copy">広告文</option>
                    <option value="lp">LPテキスト</option>
                    <option value="sns">SNS投稿</option>
                    <option value="video_script">動画台本</option>
                    <option value="banner_text">バナー文言</option>
                    <option value="other">その他</option>
                  </Select>
                </Field>
                <Field label="クライアント" optional>
                  <Select name="clientId" required={false}>
                    <option value="">未選択</option>
                    {clients.map((client) => (
                      <option key={client.id} value={client.id}>{client.name}</option>
                    ))}
                  </Select>
                </Field>
                <Field label="案件" optional>
                  <Select name="projectId" required={false}>
                    <option value="">未選択</option>
                    {projects.map((project) => (
                      <option key={project.id} value={project.id}>{project.name}</option>
                    ))}
                  </Select>
                </Field>
                <Field label="チェック対象テキスト" hint="法的判断ではなく、確認候補を洗い出すための原稿を入力します。">
                  <TextArea name="originalText" placeholder="例: No.1表現、効果効能の強い断定、比較表現などを含む広告文案" />
                </Field>
                <div className="flex items-end">
                  <Button className="w-full" type="submit">
                    <SearchCheck className="size-4" />
                    チェックする
                  </Button>
                </div>
              </form>
            </CardContent>
          </Card>
          <div className="grid gap-3 lg:grid-cols-2">
            {creativeReviews.map((review) => {
              const highCount = review.findings.filter((finding) => finding.severity === "high").length;
              const mediumCount = review.findings.filter((finding) => finding.severity === "medium").length;
              const lowCount = review.findings.filter((finding) => finding.severity === "low").length;
              const requiresHumanReview = review.findings.some((finding) => finding.requiresHumanReview);

              return (
                <Card className="rounded-md" key={review.id}>
                  <CardHeader>
                    <div className="flex items-start justify-between gap-2">
                      <div className="space-y-2">
                        <div className="flex flex-wrap gap-2">
                          <CreativeRiskBadge value={review.overallRiskLevel} />
                          <Badge variant="secondary">{creativeStatusLabel(review.status)}</Badge>
                          {review.humanReviewed ? <Badge variant="default">人間レビュー済み</Badge> : null}
                        </div>
                        <CardTitle className="text-base">{review.title}</CardTitle>
                        <CardDescription>
                          {creativeContentTypeLabel(review.contentType)} / {review.user.name} / {formatDate(review.createdAt)}
                        </CardDescription>
                      </div>
                      <DeleteButton kind="creative_review" id={review.id} />
                    </div>
                  </CardHeader>
                  <CardContent className="space-y-3 text-sm">
                    <div className="grid gap-2 sm:grid-cols-4">
                      <div className="rounded-md border p-3">
                        <p className="text-xs text-muted-foreground">検出件数</p>
                        <p className="text-lg font-semibold">{review.findings.length}件</p>
                      </div>
                      <div className="rounded-md border p-3">
                        <p className="text-xs text-muted-foreground">高</p>
                        <p className="text-lg font-semibold text-red-600">{highCount}件</p>
                      </div>
                      <div className="rounded-md border p-3">
                        <p className="text-xs text-muted-foreground">中</p>
                        <p className="text-lg font-semibold text-yellow-700">{mediumCount}件</p>
                      </div>
                      <div className="rounded-md border p-3">
                        <p className="text-xs text-muted-foreground">低</p>
                        <p className="text-lg font-semibold text-blue-700">{lowCount}件</p>
                      </div>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {review.client ? <Badge variant="outline">{review.client.name}</Badge> : null}
                      {review.project ? <Badge variant="outline">{review.project.name}</Badge> : null}
                      {requiresHumanReview ? (
                        <Badge className="border-red-200 bg-red-50 text-red-700" variant="outline">
                          人間レビュー推奨
                        </Badge>
                      ) : (
                        <Badge variant="secondary">通常確認</Badge>
                      )}
                    </div>
                    <details className="rounded-md border p-3">
                      <summary className="cursor-pointer font-medium">詳細を表示</summary>
                      <div className="mt-3 space-y-3">
                        <div>
                          <p className="mb-1 text-xs font-semibold">入力テキスト</p>
                          <pre className="max-h-64 overflow-auto whitespace-pre-wrap rounded-md bg-muted p-3 font-sans text-xs leading-5">
                            {review.originalText}
                          </pre>
                        </div>
                        {review.findings.length === 0 ? (
                          <p className="rounded-md bg-muted p-3 text-xs text-muted-foreground">
                            登録済みキーワードではリスク表現は検出されませんでした。ただし最終確認は専門担当者が行ってください。
                          </p>
                        ) : (
                          <div className="space-y-2">
                            {review.findings.map((finding) => (
                              <div className="rounded-md border p-3" key={finding.id}>
                                <div className="flex flex-wrap items-center gap-2">
                                  <Badge variant="outline">{finding.matchedText}</Badge>
                                  <Badge variant="secondary">{finding.category}</Badge>
                                  <CreativeRiskBadge value={finding.severity} />
                                  {finding.requiresHumanReview ? (
                                    <Badge className="border-red-200 bg-red-50 text-red-700" variant="outline">
                                      人間レビュー推奨
                                    </Badge>
                                  ) : null}
                                </div>
                                <p className="mt-2 text-muted-foreground">理由: {finding.reason}</p>
                                <p className="mt-1 rounded-md bg-muted p-2 text-xs">
                                  修正例: {finding.suggestedRevision}
                                </p>
                              </div>
                            ))}
                          </div>
                        )}
                        {canReview ? (
                          <form action={updateCreativeReviewStatus} className="grid gap-3 rounded-md border p-3 md:grid-cols-3">
                            <input type="hidden" name="id" value={review.id} />
                            <Field label="ステータス">
                              <Select name="status" defaultValue={review.status}>
                                <option value="draft">下書き</option>
                                <option value="reviewed">確認済み</option>
                                <option value="approved">承認</option>
                                <option value="rejected">差し戻し</option>
                              </Select>
                            </Field>
                            <label className="flex items-center gap-2 pt-6 text-sm font-medium">
                              <input name="humanReviewed" defaultChecked={review.humanReviewed} type="checkbox" />
                              人間レビュー済み
                            </label>
                            <Button className="self-end" size="sm" type="submit">レビュー状態を更新</Button>
                          </form>
                        ) : null}
                      </div>
                    </details>
                    {review.reviewer ? (
                      <p className="text-xs text-muted-foreground">レビュー担当: {review.reviewer.name}</p>
                    ) : null}
                  </CardContent>
                </Card>
              );
            })}
            {creativeReviews.length === 0 ? (
              <EmptyState
                actionHref="#creative-reviews"
                actionLabel="チェックを作成"
                className="lg:col-span-2"
                title="広告表現チェックはまだありません"
                description="広告文やLPテキストを入力すると、薬機法・景表法・媒体審査観点の確認候補をルールベースで保存できます。"
              />
            ) : null}
          </div>
        </Panel>

        <Panel
          id="requests"
          title="AI利用申請 / 承認"
          description="member は自分の申請を作成し、admin はクライアント確認・法務確認・著作権確認を見て承認/却下します。"
          icon={<ClipboardCheck className="size-4" aria-hidden="true" />}
        >
          <Card className="rounded-md">
            <CardHeader><CardTitle>利用申請を作成</CardTitle></CardHeader>
            <CardContent>
              <form action={createUsageRequest} className="grid gap-3 md:grid-cols-3">
                <Field label="タイトル" hint="例: SNS投稿案作成での生成AI利用"><TextInput name="title" /></Field>
                <Field label="AIツール" optional><Select name="toolId" required={false}><option value="">未選択</option>{tools.map((tool) => <option key={tool.id} value={tool.id}>{tool.name}</option>)}</Select></Field>
                <Field label="案件" optional><Select name="projectId" required={false}><option value="">未選択</option>{projects.map((project) => <option key={project.id} value={project.id}>{project.name}</option>)}</Select></Field>
                <Field label="目的" hint="制作、分析、社内レビューなど、AIを使う業務目的を具体的に記載します。"><TextArea name="purpose" /></Field>
                <Field label="入力データ種別" hint="未公開キャンペーン情報、個人情報、クライアント資料を含まないか確認します。"><TextArea name="dataCategory" /></Field>
                <div className="space-y-2 rounded-md border bg-muted/20 p-3 text-sm font-medium md:pt-3">
                  <p className="text-xs font-normal text-muted-foreground">承認判断に必要な確認項目です。</p>
                  <label className="flex items-center gap-2"><input name="clientCheck" type="checkbox" />クライアント確認済み</label>
                  <label className="flex items-center gap-2"><input name="legalCheck" type="checkbox" />法務/媒体審査観点を確認済み</label>
                  <label className="flex items-center gap-2"><input name="copyrightCheck" type="checkbox" />著作権・肖像権観点を確認済み</label>
                </div>
                <Button className="md:col-span-3" type="submit"><Plus className="size-4" />申請</Button>
              </form>
            </CardContent>
          </Card>
          <div className="grid gap-3 lg:grid-cols-2">
            {requests.map((request) => (
              <Card className="rounded-md" key={request.id}>
                <CardHeader>
                  <div className="flex items-start justify-between gap-2">
                    <div className="space-y-2">
                      <StatusBadge value={request.status} />
                      <CardTitle className="text-base">{request.title}</CardTitle>
                      <CardDescription>{request.applicant.name} / {request.tool?.name ?? "ツール未選択"} / {request.project?.name ?? "案件未選択"}</CardDescription>
                    </div>
                    <DeleteButton kind="request" id={request.id} />
                  </div>
                </CardHeader>
                <CardContent className="space-y-3 text-sm">
                  <p>{request.purpose}</p>
                  <p className="rounded-md bg-muted p-2 text-xs">{request.dataCategory}</p>
                  <div className="flex flex-wrap gap-2">
                    <Badge variant={request.clientCheck ? "default" : "secondary"}>クライアント確認</Badge>
                    <Badge variant={request.legalCheck ? "default" : "secondary"}>法務/媒体審査</Badge>
                    <Badge variant={request.copyrightCheck ? "default" : "secondary"}>権利確認</Badge>
                  </div>
                  {request.rejectionReason ? <p className="text-destructive">{request.rejectionReason}</p> : null}
                  {request.status === "APPROVED" ? (
                    <Button asChild size="sm" variant="outline">
                      <a href={`/?requestId=${request.id}#logs`}>
                        <ArrowRight className="size-4" aria-hidden="true" />
                        この申請から利用ログを作成
                      </a>
                    </Button>
                  ) : null}
                  {canReview ? (
                    <form action={reviewUsageRequest} className="grid gap-2 rounded-md border p-3">
                      <input type="hidden" name="id" value={request.id} />
                      <Field label="判断"><Select name="status" defaultValue={request.status}><option value="PENDING">承認待ち</option><option value="APPROVED">承認</option><option value="REJECTED">却下</option></Select></Field>
                      <Field label="却下理由"><TextInput name="rejectionReason" defaultValue={request.rejectionReason ?? ""} required={false} /></Field>
                      <Button size="sm" type="submit">更新</Button>
                    </form>
                  ) : null}
                </CardContent>
              </Card>
            ))}
            {requests.length === 0 ? (
              <EmptyState
                actionHref="#requests"
                actionLabel="申請を作成"
                className="lg:col-span-2"
                title={canViewOrganizationActivity ? "AI利用申請はまだありません" : "あなたのAI利用申請はまだありません"}
                description="AIツール、案件、入力データ種別、クライアント確認・法務/媒体審査・権利確認の状態を登録します。"
              />
            ) : null}
          </div>
        </Panel>

        <Panel
          id="logs"
          title="AI利用ログ"
          description="承認済み申請に紐づけ、業務種別、出力先、削減時間、品質、リスク有無を記録します。"
          icon={<Layers3 className="size-4" aria-hidden="true" />}
        >
          <Card className="rounded-md">
            <CardHeader><CardTitle>利用ログを作成</CardTitle></CardHeader>
            <CardContent>
              {selectedRequest ? (
                <div className="mb-4 rounded-md border bg-muted/40 p-3 text-sm">
                  <p className="font-medium">申請内容を引き継いでいます: {selectedRequest.title}</p>
                  <div className="mt-2 grid gap-2 text-muted-foreground md:grid-cols-2">
                    <p>AIツール: {selectedRequest.tool?.name ?? "未選択"}</p>
                    <p>クライアント: {selectedRequest.project?.client.name ?? "未選択"}</p>
                    <p>案件: {selectedRequest.project?.name ?? "未選択"}</p>
                    <p>入力データ: {selectedRequest.dataCategory}</p>
                  </div>
                </div>
              ) : null}
              <form action={createUsageLog} className="grid gap-3 md:grid-cols-3">
                {selectedRequest ? (
                  <>
                    <input type="hidden" name="requestId" value={selectedRequest.id} />
                    <input type="hidden" name="toolId" value={selectedRequest.toolId ?? ""} />
                    <input type="hidden" name="projectId" value={selectedRequest.projectId ?? ""} />
                  </>
                ) : null}
                <Field label="利用目的" hint="承認済み申請から来た場合は目的を引き継ぎます。">
                  <TextArea name="usagePurpose" defaultValue={selectedRequest?.purpose ?? ""} />
                </Field>
                <Field label="入力データ種別" hint="クライアント情報・未公開情報を含む場合は、入力前の確認内容も残します。">
                  <TextArea name="inputDataCategory" defaultValue={selectedRequest?.dataCategory ?? ""} />
                </Field>
                <label className="flex items-center gap-2 pt-6 text-sm font-medium">
                  <input name="humanReviewed" type="checkbox" />
                  人間レビュー実施済み
                </label>
                {!selectedRequest ? (
                  <>
                    <Field label="承認済み申請" optional><Select name="requestId" required={false}><option value="">紐づけなし</option>{loggableRequests.map((request) => <option key={request.id} value={request.id}>{request.title}</option>)}</Select></Field>
                    <Field label="AIツール" optional><Select name="toolId" required={false}><option value="">未選択</option>{tools.map((tool) => <option key={tool.id} value={tool.id}>{tool.name}</option>)}</Select></Field>
                    <Field label="案件" optional><Select name="projectId" required={false}><option value="">未選択</option>{projects.map((project) => <option key={project.id} value={project.id}>{project.name}</option>)}</Select></Field>
                  </>
                ) : null}
                <Field label="テンプレート" optional><Select name="templateId" required={false}><option value="">未選択</option>{templates.map((template) => <option key={template.id} value={template.id}>{template.title}</option>)}</Select></Field>
                <Field label="業務種別"><TextInput name="workType" defaultValue="広告文案" /></Field>
                <Field label="削減時間(分)" hint="制作・確認・修正で短縮できた概算時間です。"><TextInput name="minutesSaved" type="number" defaultValue={30} min={0} /></Field>
                <Field label="品質スコア(1-5)" hint="1が低く、5が高い自己評価です。"><TextInput name="qualityScore" type="number" defaultValue={4} min={1} max={5} /></Field>
                <Field label="出力先"><TextInput name="outputDestination" defaultValue="社内レビュー資料" /></Field>
                <label className="flex items-center gap-2 pt-6 text-sm font-medium"><input name="riskIncident" type="checkbox" />リスク事象あり</label>
                <Field label="内容"><TextArea name="description" /></Field>
                <Field label="リスクメモ" optional><TextArea name="riskMemo" required={false} /></Field>
                <Button className="md:col-span-3" type="submit"><Plus className="size-4" />記録</Button>
              </form>
            </CardContent>
          </Card>
          <div className="grid gap-3 lg:grid-cols-2">
            {logs.map((log) => (
              <Card className="rounded-md" key={log.id}>
                <CardHeader>
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <CardTitle className="text-base">{log.workType} / {log.minutesSaved}分削減</CardTitle>
                      <CardDescription>{log.user.name} / {log.tool?.name ?? "ツール未選択"} / {formatDate(log.createdAt)}</CardDescription>
                    </div>
                    <DeleteButton kind="log" id={log.id} />
                  </div>
                </CardHeader>
                <CardContent className="space-y-3 text-sm">
                  <p>{log.description}</p>
                  {log.usagePurpose ? <p className="text-muted-foreground">目的: {log.usagePurpose}</p> : null}
                  {log.inputDataCategory ? <p className="text-muted-foreground">入力データ: {log.inputDataCategory}</p> : null}
                  <div className="flex flex-wrap gap-2">
                    <Badge variant="secondary">品質 {log.qualityScore}/5</Badge>
                    <Badge variant={log.humanReviewed ? "default" : "secondary"}>
                      {log.humanReviewed ? "人間レビュー済み" : "人間レビュー未実施"}
                    </Badge>
                    <Badge variant={log.riskIncident ? "destructive" : "default"}>{log.riskIncident ? "リスクあり" : "リスクなし"}</Badge>
                    {log.project ? <Badge variant="outline">{log.project.name}</Badge> : null}
                  </div>
                  {log.riskMemo ? <p className="rounded-md bg-muted p-2 text-xs">{log.riskMemo}</p> : null}
                  <details className="rounded-md border p-3">
                    <summary className="cursor-pointer font-medium">編集</summary>
                    <form action={updateUsageLog} className="mt-3 grid gap-3">
                      <input type="hidden" name="id" value={log.id} />
                      <Field label="利用目的"><TextArea name="usagePurpose" defaultValue={log.usagePurpose} /></Field>
                      <Field label="入力データ種別"><TextArea name="inputDataCategory" defaultValue={log.inputDataCategory} /></Field>
                      <Field label="承認済み申請"><Select name="requestId" defaultValue={log.requestId ?? ""} required={false}><option value="">紐づけなし</option>{loggableRequests.map((request) => <option key={request.id} value={request.id}>{request.title}</option>)}</Select></Field>
                      <Field label="AIツール"><Select name="toolId" defaultValue={log.toolId ?? ""} required={false}><option value="">未選択</option>{tools.map((tool) => <option key={tool.id} value={tool.id}>{tool.name}</option>)}</Select></Field>
                      <Field label="案件"><Select name="projectId" defaultValue={log.projectId ?? ""} required={false}><option value="">未選択</option>{projects.map((project) => <option key={project.id} value={project.id}>{project.name}</option>)}</Select></Field>
                      <Field label="テンプレート"><Select name="templateId" defaultValue={log.templateId ?? ""} required={false}><option value="">未選択</option>{templates.map((template) => <option key={template.id} value={template.id}>{template.title}</option>)}</Select></Field>
                      <Field label="業務種別"><TextInput name="workType" defaultValue={log.workType} /></Field>
                      <Field label="内容"><TextArea name="description" defaultValue={log.description} /></Field>
                      <Field label="出力先"><TextInput name="outputDestination" defaultValue={log.outputDestination} /></Field>
                      <Field label="削減時間"><TextInput name="minutesSaved" type="number" defaultValue={log.minutesSaved} /></Field>
                      <Field label="品質"><TextInput name="qualityScore" type="number" defaultValue={log.qualityScore} /></Field>
                      <label className="flex items-center gap-2 text-sm font-medium"><input name="humanReviewed" defaultChecked={log.humanReviewed} type="checkbox" />人間レビュー済み</label>
                      <label className="flex items-center gap-2 text-sm font-medium"><input name="riskIncident" defaultChecked={log.riskIncident} type="checkbox" />リスクあり</label>
                      <Field label="リスクメモ"><TextArea name="riskMemo" defaultValue={log.riskMemo} required={false} /></Field>
                      <Button size="sm" type="submit">保存</Button>
                    </form>
                  </details>
                </CardContent>
              </Card>
            ))}
            {logs.length === 0 ? (
              <EmptyState
                actionHref={loggableRequests.length > 0 ? "#logs" : "#requests"}
                actionLabel={loggableRequests.length > 0 ? "ログを作成" : "先に申請する"}
                className="lg:col-span-2"
                title={canViewOrganizationActivity ? "AI利用ログはまだありません" : "あなたのAI利用ログはまだありません"}
                description="承認済み申請に紐づけて、削減時間、品質、人間レビュー、リスクメモを記録します。"
              />
            ) : null}
          </div>
        </Panel>

        {canViewAudit ? (
          <Panel
            id="audit"
            title="簡易監査ログ"
            description="ログイン、申請、承認、利用ログ、ルール/ツール操作、CSV出力の履歴と変更前後のデータを確認します。"
            icon={<History className="size-4" aria-hidden="true" />}
          >
            <Card className="rounded-md">
              <CardHeader>
                <CardTitle>主要操作の履歴</CardTitle>
                <CardDescription>最新80件を表示します。</CardDescription>
              </CardHeader>
              <CardContent className="overflow-x-auto">
                <table className="w-full min-w-[1180px] text-left text-sm">
                  <thead className="border-b text-muted-foreground">
                    <tr>
                      <th className="py-2 pr-4 font-medium">日時</th>
                      <th className="py-2 pr-4 font-medium">ユーザー</th>
                      <th className="py-2 pr-4 font-medium">アクション</th>
                      <th className="py-2 pr-4 font-medium">対象</th>
                      <th className="py-2 pr-4 font-medium">IP</th>
                      <th className="py-2 pr-4 font-medium">User-Agent</th>
                      <th className="py-2 pr-4 font-medium">詳細</th>
                      <th className="py-2 pr-4 font-medium">変更前/後</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y">
                    {auditLogs.map((auditLog) => (
                      <tr key={auditLog.id}>
                        <td className="py-2 pr-4 whitespace-nowrap">{formatDate(auditLog.createdAt)}</td>
                        <td className="py-2 pr-4 whitespace-nowrap">{auditLog.user?.name ?? "-"}</td>
                        <td className="py-2 pr-4 whitespace-nowrap">{auditLog.action}</td>
                        <td className="py-2 pr-4 whitespace-nowrap">{auditLog.resourceType}</td>
                        <td className="py-2 pr-4 whitespace-nowrap">{auditLog.ipAddress ?? "-"}</td>
                        <td className="max-w-64 py-2 pr-4">
                          <span className="line-clamp-2">{auditLog.userAgent ?? "-"}</span>
                        </td>
                        <td className="py-2 pr-4">{auditLog.detail}</td>
                        <td className="py-2 pr-4">
                          <AuditDataDetails beforeData={auditLog.beforeData} afterData={auditLog.afterData} />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {auditLogs.length === 0 ? (
                  <p className="py-4 text-sm text-muted-foreground">監査ログはまだありません。</p>
                ) : null}
              </CardContent>
            </Card>
          </Panel>
        ) : null}
      </div>
    </main>
  );
}
