import { Bot, ShieldCheck } from "lucide-react";

import { login } from "@/app/actions";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

export default async function LoginPage({
  searchParams,
}: {
  searchParams?: Promise<{ error?: string }>;
}) {
  const params = await searchParams;

  return (
    <main className="flex min-h-screen items-center justify-center bg-background px-4 py-8">
      <Card className="w-full max-w-md rounded-md">
        <CardHeader className="space-y-3">
          <div className="flex size-11 items-center justify-center rounded-md bg-primary text-primary-foreground">
            <Bot className="size-5" aria-hidden="true" />
          </div>
          <div>
            <CardTitle className="text-2xl">AI Enablement Cloud</CardTitle>
            <CardDescription>
              広告会社向け 生成AI導入・運用定着SaaS
            </CardDescription>
          </div>
        </CardHeader>
        <CardContent>
          <form action={login} className="space-y-4">
            <label className="grid gap-1.5 text-sm font-medium">
              メールアドレス
              <input
                name="email"
                defaultValue="admin@example.com"
                autoComplete="email"
                className="h-10 rounded-md border border-input bg-background px-3 text-sm shadow-sm outline-none transition-colors focus:border-primary focus:ring-2 focus:ring-ring"
                type="email"
                required
              />
              <span className="text-xs font-normal text-muted-foreground">
                デモでは管理者またはメンバーのメールアドレスを使えます。
              </span>
            </label>
            <label className="grid gap-1.5 text-sm font-medium">
              パスワード
              <input
                name="password"
                defaultValue="password"
                autoComplete="current-password"
                className="h-10 rounded-md border border-input bg-background px-3 text-sm shadow-sm outline-none transition-colors focus:border-primary focus:ring-2 focus:ring-ring"
                type="password"
                required
              />
            </label>
            {params?.error ? (
              <p className="rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">
                メールアドレスまたはパスワードが違います。
              </p>
            ) : null}
            <Button className="w-full" type="submit">
              <ShieldCheck className="size-4" aria-hidden="true" />
              ログイン
            </Button>
          </form>
          <div className="mt-5 rounded-md border bg-muted/50 p-3 text-sm text-muted-foreground">
            admin@example.com / password（管理者ユーザー）
            <br />
            member@example.com / password（メンバーユーザー）
          </div>
        </CardContent>
      </Card>
    </main>
  );
}
