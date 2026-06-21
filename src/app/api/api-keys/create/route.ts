import crypto from "node:crypto";

import { NextResponse } from "next/server";

import { assertAdmin, getCurrentUser } from "@/lib/auth";
import { normalizeApiKeyScopes, normalizeApiKeyStatus } from "@/lib/external-api";
import { prisma } from "@/lib/prisma";

function text(formData: FormData, key: string) {
  return String(formData.get(key) ?? "").trim();
}

function optionalDate(formData: FormData, key: string) {
  const value = text(formData, key);
  return value ? new Date(value) : null;
}

function apiKeyHash(value: string) {
  return crypto.createHash("sha256").update(value).digest("hex");
}

function newApiKeySecret() {
  return `aip_${crypto.randomBytes(24).toString("base64url")}`;
}

function escapeHtml(value: string) {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

function html({ title, body }: { title: string; body: string }) {
  return new NextResponse(
    `<!doctype html>
<html lang="ja">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>${escapeHtml(title)}</title>
    <style>
      body { margin: 0; background: #f6f7f9; color: #172033; font-family: system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif; }
      main { box-sizing: border-box; max-width: 760px; margin: 0 auto; padding: 40px 20px; }
      .card { border: 1px solid #d8e1ee; border-radius: 8px; background: #fff; padding: 24px; }
      h1 { margin: 0 0 12px; font-size: 22px; }
      p { line-height: 1.7; }
      code { display: block; overflow-wrap: anywhere; border-radius: 8px; background: #101827; color: #f9fbff; padding: 14px; font-size: 14px; }
      a { display: inline-flex; align-items: center; min-height: 36px; border-radius: 7px; border: 1px solid #12365f; padding: 0 12px; color: #12365f; background: #fff; text-decoration: none; font-weight: 700; }
      .actions { display: flex; flex-wrap: wrap; gap: 10px; margin-top: 18px; }
      .warning { border-radius: 8px; background: #fff7ed; border: 1px solid #fed7aa; padding: 12px; }
    </style>
  </head>
  <body>
    <main>
      <div class="card">${body}</div>
    </main>
  </body>
</html>`,
    {
      headers: {
        "Content-Type": "text/html; charset=utf-8",
        "Cache-Control": "no-store",
        "Referrer-Policy": "no-referrer",
        "Content-Security-Policy":
          "default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'",
        "X-Content-Type-Options": "nosniff",
        "X-Frame-Options": "DENY",
      },
    },
  );
}

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.redirect(new URL("/login", request.url));
  }
  try {
    assertAdmin(user.role);
  } catch {
    return html({
      title: "権限エラー",
      body: `<h1>APIキーを作成できませんでした</h1><p>外部APIキーの作成には管理者権限が必要です。</p><div class="actions"><a href="/#security-integrations">戻る</a></div>`,
    });
  }

  const formData = await request.formData();
  const providedSecret = text(formData, "secret");
  const secret = providedSecret || newApiKeySecret();

  if (!secret.startsWith("aip_") || secret.length < 24) {
    return html({
      title: "APIキー作成エラー",
      body: `<h1>APIキーを作成できませんでした</h1><p>APIキー本文は <code>aip_</code> で始まる24文字以上の値にしてください。</p><div class="actions"><a href="/#security-integrations">戻る</a></div>`,
    });
  }

  let scopes = "read:reports";
  let status = "active";
  try {
    scopes = normalizeApiKeyScopes(text(formData, "scopes"));
    status = normalizeApiKeyStatus(text(formData, "status"));
  } catch (error) {
    return html({
      title: "APIキー作成エラー",
      body: `<h1>APIキーを作成できませんでした</h1><p>${escapeHtml(error instanceof Error ? error.message : "APIキー設定が不正です。")}</p><div class="actions"><a href="/#security-integrations">戻る</a></div>`,
    });
  }

  const key = await prisma.apiKey.create({
    data: {
      organizationId: user.organizationId,
      name: text(formData, "name"),
      keyPrefix: secret.slice(0, 12),
      keyHash: apiKeyHash(secret),
      scopes,
      status,
      expiresAt: optionalDate(formData, "expiresAt"),
      createdById: user.id,
    },
  });

  await prisma.auditLog.create({
    data: {
      organizationId: user.organizationId,
      userId: user.id,
      action: "API_KEY_CREATED",
      resourceType: "api_key",
      resourceId: key.id,
      detail: `${key.name} の外部APIキーを作成しました。キー本文を一度だけ表示しました。`,
      ipAddress: request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || request.headers.get("x-real-ip"),
      userAgent: request.headers.get("user-agent"),
      afterData: {
        id: key.id,
        name: key.name,
        keyPrefix: key.keyPrefix,
        scopes: key.scopes,
        status: key.status,
        expiresAt: key.expiresAt?.toISOString() ?? null,
      },
    },
  });

  return html({
    title: "APIキーを作成しました",
    body: `<h1>APIキーを作成しました</h1>
      <p class="warning">このキー本文はこの画面で一度だけ表示されます。閉じる前に安全なパスワード管理ツールへ保存してください。</p>
      <p>キー名: ${escapeHtml(key.name)}</p>
      <p>スコープ: ${escapeHtml(key.scopes)}</p>
      <code id="secret">${escapeHtml(secret)}</code>
      <p>コピーする場合は、上のキー本文を選択してコピーしてください。</p>
      <div class="actions">
        <a href="/#security-integrations">管理画面へ戻る</a>
      </div>`,
  });
}
