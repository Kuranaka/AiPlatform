import { cookies, headers } from "next/headers";
import { notFound } from "next/navigation";

import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { prisma } from "@/lib/prisma";
import { writePublicReportAuditLog } from "@/lib/report-audit";
import { reportAccessGrantCookieName, verifyReportAccessGrant } from "@/lib/report-access";

export const dynamic = "force-dynamic";

type ReportMetricValue = string | number | boolean | null | undefined;
type ReportRow = { label: string; value: number };

function asRecord(value: unknown): Record<string, ReportMetricValue> {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, ReportMetricValue>)
    : {};
}

function asBreakdowns(value: unknown): Record<string, ReportRow[]> {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};
  return value as Record<string, ReportRow[]>;
}

function asSuggestions(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((item): item is string => typeof item === "string") : [];
}

function formatDate(value?: Date | null) {
  return value ? new Intl.DateTimeFormat("ja-JP").format(value) : "-";
}

function formatCurrency(value: ReportMetricValue) {
  const amount = Number(value ?? 0);
  return new Intl.NumberFormat("ja-JP", { style: "currency", currency: "JPY", maximumFractionDigits: 0 }).format(
    Number.isFinite(amount) ? amount : 0,
  );
}

function formatHours(value: ReportMetricValue) {
  const hours = Number(value ?? 0);
  return `${Number.isFinite(hours) ? hours : 0}h`;
}

function metricText(value: ReportMetricValue) {
  if (value === null || value === undefined) return "-";
  return String(value);
}

function Breakdown({ title, rows, suffix = "" }: { title: string; rows?: ReportRow[]; suffix?: string }) {
  const safeRows = rows ?? [];
  return (
    <Card className="rounded-md">
      <CardHeader>
        <CardTitle className="text-base">{title}</CardTitle>
      </CardHeader>
      <CardContent>
        <div className="space-y-2 text-sm">
          {safeRows.map((row) => (
            <div className="flex items-center justify-between gap-3 border-b pb-2 last:border-0" key={row.label}>
              <span>{row.label}</span>
              <span className="font-semibold">
                {row.value}
                {suffix}
              </span>
            </div>
          ))}
          {safeRows.length === 0 ? <p className="text-muted-foreground">データはありません。</p> : null}
        </div>
      </CardContent>
    </Card>
  );
}

function AccessCodeGate({ token, invalid }: { token: string; invalid: boolean }) {
  return (
    <main className="flex min-h-screen items-center justify-center bg-background px-4 py-8 text-foreground">
      <Card className="w-full max-w-md rounded-md">
        <CardHeader>
          <CardTitle>アクセスコードが必要です</CardTitle>
          <CardDescription>
            この共有レポートはアクセスコードで保護されています。共有元から受け取ったコードを入力してください。
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form action={`/reports/${token}/access`} className="grid gap-3" method="post">
            <label className="grid gap-1.5 text-sm font-medium">
              アクセスコード
              <input
                autoComplete="off"
                className="h-10 rounded-md border border-input bg-background px-3 text-sm shadow-sm outline-none transition-colors focus:border-primary focus:ring-2 focus:ring-ring"
                name="code"
                type="password"
                required
              />
            </label>
            {invalid ? (
              <p className="rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">
                アクセスコードが一致しません。
              </p>
            ) : null}
            <button className="h-10 rounded-md bg-primary px-4 text-sm font-semibold text-primary-foreground" type="submit">
              レポートを表示
            </button>
          </form>
        </CardContent>
      </Card>
    </main>
  );
}

export default async function SharedReportPage({
  params,
  searchParams,
}: {
  params: Promise<{ token: string }>;
  searchParams?: Promise<{ accessError?: string }>;
}) {
  const { token } = await params;
  const query = await searchParams;
  const cookieStore = await cookies();
  const headerStore = await headers();
  const snapshot = await prisma.reportSnapshot.findUnique({
    where: { shareToken: token },
    include: { organization: true, createdBy: true },
  });

  if (!snapshot || snapshot.status !== "published") {
    notFound();
  }

  if (snapshot.expiresAt && snapshot.expiresAt < new Date()) {
    notFound();
  }

  const accessGranted =
    !snapshot.accessCodeHash ||
    verifyReportAccessGrant(snapshot.shareToken, cookieStore.get(reportAccessGrantCookieName(snapshot.shareToken))?.value);
  if (!accessGranted) {
    return <AccessCodeGate token={token} invalid={query?.accessError === "1"} />;
  }
  await writePublicReportAuditLog({
    snapshot,
    headers: headerStore,
    action: "PUBLIC_REPORT_VIEWED",
  });

  const metrics = asRecord(snapshot.metrics);
  const breakdowns = asBreakdowns(snapshot.breakdowns);
  const suggestions = asSuggestions(snapshot.suggestions);

  return (
    <main className="min-h-screen bg-background text-foreground">
      <div className="mx-auto max-w-6xl space-y-6 px-4 py-8 sm:px-6">
        <header className="space-y-3 border-b pb-6">
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="secondary">{snapshot.organization.name}</Badge>
            <Badge variant="outline">共有レポート</Badge>
          </div>
          <div>
            <h1 className="text-2xl font-semibold">{snapshot.title}</h1>
            <p className="mt-2 text-sm text-muted-foreground">
              {formatDate(snapshot.periodStart)} - {formatDate(snapshot.periodEnd)} / 作成者:{" "}
              {snapshot.createdBy?.name ?? "不明"}
            </p>
            <a
              className="mt-3 inline-flex h-9 items-center rounded-md border px-3 text-sm font-medium underline-offset-4 hover:bg-muted"
              href={`/reports/${snapshot.shareToken}/pdf`}
            >
              PDFをダウンロード
            </a>
          </div>
        </header>

        <Card className="rounded-md border-primary/20 bg-primary/5">
          <CardHeader>
            <CardTitle>サマリー</CardTitle>
            <CardDescription>
              このレポートは作成時点のスナップショットです。最新データとは異なる場合があります。
            </CardDescription>
          </CardHeader>
          <CardContent>
            <p className="text-sm leading-6">{snapshot.summary}</p>
          </CardContent>
        </Card>

        <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {[
            ["AI利用件数", metricText(metrics.usageLogs)],
            ["利用ユーザー数", metricText(metrics.activeUsers)],
            ["総削減時間", formatHours(metrics.hoursSaved)],
            ["推定削減コスト", formatCurrency(metrics.estimatedCostSaved)],
            ["平均品質スコア", `${metricText(metrics.qualityScore)}/5`],
            ["研修完了率", `${metricText(metrics.trainingRate)}%`],
            ["高リスク利用件数", metricText(metrics.highRiskLogs)],
            ["広告表現チェック件数", metricText(metrics.creativeReviews)],
          ].map(([label, value]) => (
            <Card className="rounded-md" key={label}>
              <CardContent className="p-4">
                <p className="text-sm text-muted-foreground">{label}</p>
                <p className="mt-1 text-xl font-semibold">{value}</p>
              </CardContent>
            </Card>
          ))}
        </section>

        <section className="grid gap-4 lg:grid-cols-2">
          <Breakdown title="業務別削減時間" rows={breakdowns.workTypes} suffix="分" />
          <Breakdown title="AIツール別利用件数" rows={breakdowns.tools} suffix="件" />
          <Breakdown title="テンプレート別利用件数" rows={breakdowns.templates} suffix="件" />
          <Breakdown title="クライアント別利用件数" rows={breakdowns.clients} suffix="件" />
        </section>

        <Card className="rounded-md">
          <CardHeader>
            <CardTitle>改善提案</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-2 md:grid-cols-2">
            {suggestions.map((suggestion) => (
              <div className="rounded-md border p-3 text-sm" key={suggestion}>
                {suggestion}
              </div>
            ))}
            {suggestions.length === 0 ? <p className="text-sm text-muted-foreground">大きな改善提案はありません。</p> : null}
          </CardContent>
        </Card>

        <p className="text-xs leading-5 text-muted-foreground">
          広告表現チェックの集計は補助的な検出結果です。法的判断を行うものではありません。最終判断は専門担当者が行ってください。
        </p>
      </div>
    </main>
  );
}
