import type { ReactNode } from "react";
import {
  BarChart3,
  Bot,
  CheckCircle2,
  ClipboardCheck,
  Download,
  FileText,
  GanttChartSquare,
  GraduationCap,
  Layers3,
  Library,
  ListChecks,
  LogOut,
  Plus,
  ShieldCheck,
  Sparkles,
  Trash2,
  Users,
} from "lucide-react";

import {
  createAssessment,
  createClient,
  createPolicyRule,
  createProject,
  createRoadmapItem,
  createTemplate,
  createTool,
  createTraining,
  createUsageLog,
  createUsageRequest,
  createWorkflow,
  deleteEntity,
  logout,
  reviewUsageRequest,
  updateAssessment,
  updateClient,
  updatePolicyRule,
  updateProject,
  updateRoadmapItem,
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
import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

const inputClass =
  "h-9 w-full rounded-md border bg-background px-3 text-sm outline-none focus:ring-2 focus:ring-ring";
const textAreaClass =
  "min-h-20 w-full rounded-md border bg-background px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-ring";
const selectClass =
  "h-9 w-full rounded-md border bg-background px-3 text-sm outline-none focus:ring-2 focus:ring-ring";

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="grid gap-1.5 text-sm font-medium">
      <span>{label}</span>
      {children}
    </label>
  );
}

function TextInput({
  name,
  defaultValue,
  required = true,
  type = "text",
}: {
  name: string;
  defaultValue?: string | number | null;
  required?: boolean;
  type?: string;
}) {
  return (
    <input
      className={inputClass}
      defaultValue={defaultValue ?? ""}
      name={name}
      required={required}
      type={type}
    />
  );
}

function TextArea({
  name,
  defaultValue,
  required = true,
}: {
  name: string;
  defaultValue?: string | null;
  required?: boolean;
}) {
  return (
    <textarea
      className={textAreaClass}
      defaultValue={defaultValue ?? ""}
      name={name}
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
  children,
}: {
  id: string;
  title: string;
  description: string;
  icon: ReactNode;
  children: ReactNode;
}) {
  return (
    <section id={id} className="scroll-mt-4 space-y-4 border-t py-8">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-sm font-semibold text-primary">
            {icon}
            {title}
          </div>
          <p className="max-w-3xl text-sm text-muted-foreground">{description}</p>
        </div>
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
  const labelMap: Record<string, string> = {
    ADMIN: "admin",
    MEMBER: "member",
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

  return <Badge variant={variant}>{labelMap[value] ?? value}</Badge>;
}

function dateInput(value?: Date | null) {
  return value ? value.toISOString().slice(0, 10) : "";
}

function formatDate(value?: Date | null) {
  return value ? new Intl.DateTimeFormat("ja-JP").format(value) : "-";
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

export default async function Home() {
  const user = await requireUser();
  const isAdmin = user.role === "ADMIN";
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
      where: isAdmin ? orgWhere : { ...orgWhere, applicantId: user.id },
      include: { applicant: true, reviewedBy: true, tool: true, project: true },
      orderBy: { createdAt: "desc" },
    }),
    prisma.usageLog.findMany({
      where: isAdmin ? orgWhere : { ...orgWhere, userId: user.id },
      include: { user: true, tool: true, project: true, template: true, request: true },
      orderBy: { createdAt: "desc" },
    }),
  ]);

  const totalMinutesSaved = logs.reduce((sum, log) => sum + log.minutesSaved, 0);
  const totalHoursSaved = Math.round((totalMinutesSaved / 60) * 10) / 10;
  const averageQuality =
    logs.length > 0
      ? Math.round((logs.reduce((sum, log) => sum + log.qualityScore, 0) / logs.length) * 10) / 10
      : 0;
  const pendingRequests = requests.filter((request) => request.status === "PENDING").length;
  const approvedRequests = requests.filter((request) => request.status === "APPROVED");
  const completedTrainings = trainings.flatMap((training) => training.completions).filter(
    (completion) => completion.status === "COMPLETED",
  ).length;
  const trainingRate =
    trainings.length * users.length > 0
      ? Math.round((completedTrainings / (trainings.length * users.length)) * 100)
      : 0;
  const loggableRequests = approvedRequests.filter(
    (request) => isAdmin || request.applicantId === user.id,
  );
  const savedByWorkType = Array.from(
    logs.reduce((map, log) => {
      map.set(log.workType, (map.get(log.workType) ?? 0) + log.minutesSaved);
      return map;
    }, new Map<string, number>()),
  ).sort((a, b) => b[1] - a[1]);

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
          <nav className="flex flex-wrap items-center gap-2 text-sm">
            {[
              ["#dashboard", "効果測定"],
              ["#requests", "申請承認"],
              ["#logs", "利用ログ"],
              ["#rules", "ルール"],
              ["#templates", "テンプレ"],
              ["#training", "研修"],
            ].map(([href, label]) => (
              <a className="rounded-md px-2 py-1 text-muted-foreground hover:bg-muted hover:text-foreground" href={href} key={href}>
                {label}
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

        <div className="mt-4 flex flex-wrap gap-2">
          <CsvLink href="/api/export/usage-logs" label="利用ログCSV" />
          <CsvLink href="/api/export/usage-requests" label="申請CSV" />
          <CsvLink href="/api/export/effectiveness" label="効果測定CSV" />
        </div>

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
                      <div className="h-2 rounded-full bg-muted">
                        <div
                          className="h-2 rounded-full bg-primary"
                          style={{ width: `${Math.max(8, Math.min(100, (minutes / Math.max(totalMinutesSaved, 1)) * 100))}%` }}
                        />
                      </div>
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
          id="diagnosis"
          title="AI活用診断"
          description="ルール整備、業務活用度、教育定着などをスコア化し、導入ロードマップの起点にします。"
          icon={<ShieldCheck className="size-4" aria-hidden="true" />}
        >
          {isAdmin ? (
            <Card className="rounded-md">
              <CardHeader>
                <CardTitle>診断を追加</CardTitle>
              </CardHeader>
              <CardContent>
                <form action={createAssessment} className="grid gap-3 md:grid-cols-2">
                  <Field label="カテゴリ"><TextInput name="category" /></Field>
                  <Field label="スコア"><TextInput name="score" type="number" defaultValue={60} /></Field>
                  <Field label="現状メモ"><TextArea name="note" /></Field>
                  <Field label="推奨アクション"><TextArea name="recommendation" /></Field>
                  <Button className="md:col-span-2" type="submit"><Plus className="size-4" />追加</Button>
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
                      <CardDescription>スコア {assessment.score}/100</CardDescription>
                    </div>
                    {isAdmin ? <DeleteButton kind="assessment" id={assessment.id} /> : null}
                  </div>
                </CardHeader>
                <CardContent className="space-y-3 text-sm">
                  <p>{assessment.note}</p>
                  <p className="text-muted-foreground">{assessment.recommendation}</p>
                  {isAdmin ? (
                    <details className="rounded-md border p-3">
                      <summary className="cursor-pointer text-sm font-medium">編集</summary>
                      <form action={updateAssessment} className="mt-3 grid gap-3">
                        <input type="hidden" name="id" value={assessment.id} />
                        <Field label="カテゴリ"><TextInput name="category" defaultValue={assessment.category} /></Field>
                        <Field label="スコア"><TextInput name="score" type="number" defaultValue={assessment.score} /></Field>
                        <Field label="現状メモ"><TextArea name="note" defaultValue={assessment.note} /></Field>
                        <Field label="推奨アクション"><TextArea name="recommendation" defaultValue={assessment.recommendation} /></Field>
                        <Button size="sm" type="submit">保存</Button>
                      </form>
                    </details>
                  ) : null}
                </CardContent>
              </Card>
            ))}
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
          </div>
        </Panel>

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
                  <Field label="対象ロール"><Select name="requiredFor" required={false}><option value="">全員</option><option value="ADMIN">admin</option><option value="MEMBER">member</option></Select></Field>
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
                          <Field label="対象ロール"><Select name="requiredFor" defaultValue={training.requiredFor ?? ""} required={false}><option value="">全員</option><option value="ADMIN">admin</option><option value="MEMBER">member</option></Select></Field>
                          <Field label="説明"><TextArea name="description" defaultValue={training.description} /></Field>
                          <Button size="sm" type="submit">保存</Button>
                        </form>
                      </details>
                    ) : null}
                  </CardContent>
                </Card>
              );
            })}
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
                <Field label="タイトル"><TextInput name="title" /></Field>
                <Field label="AIツール"><Select name="toolId" required={false}><option value="">未選択</option>{tools.map((tool) => <option key={tool.id} value={tool.id}>{tool.name}</option>)}</Select></Field>
                <Field label="案件"><Select name="projectId" required={false}><option value="">未選択</option>{projects.map((project) => <option key={project.id} value={project.id}>{project.name}</option>)}</Select></Field>
                <Field label="目的"><TextArea name="purpose" /></Field>
                <Field label="入力データ種別"><TextArea name="dataCategory" /></Field>
                <div className="space-y-2 pt-6 text-sm font-medium">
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
                  {isAdmin ? (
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
              <form action={createUsageLog} className="grid gap-3 md:grid-cols-3">
                <Field label="承認済み申請"><Select name="requestId" required={false}><option value="">紐づけなし</option>{loggableRequests.map((request) => <option key={request.id} value={request.id}>{request.title}</option>)}</Select></Field>
                <Field label="AIツール"><Select name="toolId" required={false}><option value="">未選択</option>{tools.map((tool) => <option key={tool.id} value={tool.id}>{tool.name}</option>)}</Select></Field>
                <Field label="案件"><Select name="projectId" required={false}><option value="">未選択</option>{projects.map((project) => <option key={project.id} value={project.id}>{project.name}</option>)}</Select></Field>
                <Field label="テンプレート"><Select name="templateId" required={false}><option value="">未選択</option>{templates.map((template) => <option key={template.id} value={template.id}>{template.title}</option>)}</Select></Field>
                <Field label="業務種別"><TextInput name="workType" defaultValue="広告文案" /></Field>
                <Field label="削減時間(分)"><TextInput name="minutesSaved" type="number" defaultValue={30} /></Field>
                <Field label="品質スコア(1-5)"><TextInput name="qualityScore" type="number" defaultValue={4} /></Field>
                <Field label="出力先"><TextInput name="outputDestination" defaultValue="社内レビュー資料" /></Field>
                <label className="flex items-center gap-2 pt-6 text-sm font-medium"><input name="riskIncident" type="checkbox" />リスク事象あり</label>
                <Field label="内容"><TextArea name="description" /></Field>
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
                  <div className="flex flex-wrap gap-2">
                    <Badge variant="secondary">品質 {log.qualityScore}/5</Badge>
                    <Badge variant={log.riskIncident ? "destructive" : "default"}>{log.riskIncident ? "リスクあり" : "リスクなし"}</Badge>
                    {log.project ? <Badge variant="outline">{log.project.name}</Badge> : null}
                  </div>
                  <details className="rounded-md border p-3">
                    <summary className="cursor-pointer font-medium">編集</summary>
                    <form action={updateUsageLog} className="mt-3 grid gap-3">
                      <input type="hidden" name="id" value={log.id} />
                      <Field label="承認済み申請"><Select name="requestId" defaultValue={log.requestId ?? ""} required={false}><option value="">紐づけなし</option>{loggableRequests.map((request) => <option key={request.id} value={request.id}>{request.title}</option>)}</Select></Field>
                      <Field label="AIツール"><Select name="toolId" defaultValue={log.toolId ?? ""} required={false}><option value="">未選択</option>{tools.map((tool) => <option key={tool.id} value={tool.id}>{tool.name}</option>)}</Select></Field>
                      <Field label="案件"><Select name="projectId" defaultValue={log.projectId ?? ""} required={false}><option value="">未選択</option>{projects.map((project) => <option key={project.id} value={project.id}>{project.name}</option>)}</Select></Field>
                      <Field label="テンプレート"><Select name="templateId" defaultValue={log.templateId ?? ""} required={false}><option value="">未選択</option>{templates.map((template) => <option key={template.id} value={template.id}>{template.title}</option>)}</Select></Field>
                      <Field label="業務種別"><TextInput name="workType" defaultValue={log.workType} /></Field>
                      <Field label="内容"><TextArea name="description" defaultValue={log.description} /></Field>
                      <Field label="出力先"><TextInput name="outputDestination" defaultValue={log.outputDestination} /></Field>
                      <Field label="削減時間"><TextInput name="minutesSaved" type="number" defaultValue={log.minutesSaved} /></Field>
                      <Field label="品質"><TextInput name="qualityScore" type="number" defaultValue={log.qualityScore} /></Field>
                      <label className="flex items-center gap-2 text-sm font-medium"><input name="riskIncident" defaultChecked={log.riskIncident} type="checkbox" />リスクあり</label>
                      <Button size="sm" type="submit">保存</Button>
                    </form>
                  </details>
                </CardContent>
              </Card>
            ))}
          </div>
        </Panel>
      </div>
    </main>
  );
}
