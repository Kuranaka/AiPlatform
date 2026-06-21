# AI Enablement Cloud

広告会社向けの「生成AI導入・運用定着SaaS」MVPです。AI監視やDLPではなく、ChatGPT、Claude、Gemini、画像生成AIなどを安全に導入し、社内ルール、業務別テンプレート、利用申請、承認、利用ログ、効果測定までを一通り回すための業務アプリです。

## 主な機能

- メール/パスワード認証（パスワードはハッシュ保存、セッションCookieは `AUTH_SESSION_SECRET` で署名）
- 組織、ユーザー、owner/admin/manager/reviewer/member/viewer ロール
- AI活用診断
- 業務棚卸し
- AI導入ロードマップ
- AIツール台帳
- 社内AI利用ルール
- クライアント/案件管理
- プロンプトテンプレート管理
- 社員研修/完了管理
- AI利用申請
- admin による承認/却下
- アプリ内通知（申請作成、審査結果、広告表現チェックの人間レビュー推奨）
- 外部通知チャネル設定、送信予定ログ、SMTPメール送信、Webhook送信ジョブ
- 契約/プラン管理、Stripe Checkout / Customer Portal、外部決済Webhook受信ログ
- OIDC SSOログイン / SSO設定 / 外部APIキー管理
- Chrome拡張ヘルパー（監視ではなく、ルール/テンプレート/利用ログへの導線）
- 導入支援パッケージ管理（支援タスク、担当者、期限、進捗）
- テンプレート資産マーケットプレイス（外部販売・決済は未接続）
- AI利用ログ
- 削減時間を含む効果測定ダッシュボード
- admin向けの利用ログ、申請、効果測定の CSV 出力
- admin向けAI導入セットアップ進捗
- AI導入診断レポート
- 月次AI活用レポート
- 月次AI活用レポートの共有URLスナップショット / PDF出力
- 承認済み申請からの利用ログ作成
- 簡易監査ログ

## デモログイン

```text
admin@example.com / password
owner@example.com / password
manager@example.com / password
reviewer@example.com / password
member@example.com / password
viewer@example.com / password
```

owner/admin は全機能とCSV出力を利用できます。manager は組織内の申請・ログ・月次レポートを確認できます。reviewer は申請承認と広告表現チェックレビューを担当できます。member は自分の申請・ログ作成、ルール/ツール/テンプレート/研修閲覧、研修ステータス更新ができます。viewer は閲覧中心です。

## セットアップ

```bash
npm install
cp .env.example .env
docker compose up -d
npm run prisma:migrate
npm run db:seed
npm run build
npm run start
```

この環境では PostgreSQL が `postgresql://postgres:postgres@localhost:5432/ai_platform?schema=public` で動く前提です。

## 開発コマンド

```bash
npm run dev
npm run build
npm run lint
npm run prisma:generate
npm run prisma:migrate
npm run prisma:studio
npm run db:seed
```

DB 接続確認は `GET /api/health/db`、adminのCSV出力は `/api/export/usage-logs`、`/api/export/usage-requests`、`/api/export/effectiveness` で確認できます。
全ルートには、クリックジャッキングやMIME sniffingを抑える基本セキュリティヘッダーを付与しています。
通知は画面内の「通知」セクションで確認します。
外部通知設定ではメール、Slack、Chatwork、Teams、Webhookの通知先と対象イベントを管理し、通知作成時に送信予定ログを残します。メールは `SMTP_HOST` / `SMTP_PORT` / `SMTP_FROM` / `SMTP_USER` / `SMTP_PASS` などの環境変数でSMTP送信できます。Slack/Teams/Chatwork/Webhookは `secretRef` に対応する環境変数URLへPOSTできます。Webhook系チャネルでは `secretRef` が必須で、DBへURLやトークン本文を保存しません。`NOTIFICATION_DISPATCH_SECRET` を設定すると、cron/ジョブから `POST /api/notifications/dispatch` を実行できます。
契約/プラン管理では、組織ごとのプラン、契約ステータス、席数、契約期間、外部決済IDの受け皿を管理できます。手動更新できる契約ステータスと外部決済IDの形式は制限しています。`STRIPE_SECRET_KEY` と `STRIPE_PRICE_STANDARD` などのPrice IDを設定すると、管理画面からStripe Checkoutへ遷移できます。`externalCustomerId` がある契約ではCustomer Portalも開けます。`STRIPE_WEBHOOK_SECRET` を設定するとStripe-Signatureを検証して `POST /api/billing/webhook` で決済イベントを受信し、契約情報へ反映してイベントログを残せます。内部連携用には `BILLING_WEBHOOK_SECRET` と `x-billing-webhook-secret` も利用できます。
SSO/API設定では、OIDC/SAMLの接続情報と外部APIキーのprefix/hash、スコープ、期限、状態を管理できます。OIDCはPKCE S256付きでログイン画面から認証開始し、コールバックでIDトークン署名、issuer、audience、期限、nonce、未検証メールを確認したうえで既存ユーザー照合または対象ドメインのユーザー作成を行います。SAMLは設定台帳です。シークレット本文はDBに保存せず、SSOの `secretRef` / `certificateRef` には環境変数名またはシークレット名だけを登録します。許可ロールは実在するロール名だけを受け付けます。
導入支援パッケージ管理では、初期診断、社内ルール整備、研修、テンプレート展開、月次レビューなどの支援タスクを担当者・期限・進捗つきで管理できます。担当者は同一組織のユーザーに限定され、ステータスや期間も保存時に検証します。
テンプレート資産マーケットプレイスでは、プロンプトテンプレート、社内AI利用ルール、研修、ロードマップを広告会社向け資産として登録し、公開済み資産だけを既存機能へ展開できます。外部販売、決済、公開ストアは未接続です。
月次AI活用レポートでは、指定期間の集計を共有URLつきスナップショットとして保存し、`/reports/[token]/pdf` からPDFをダウンロードできます。共有レポート作成時は対象期間、有効期限、時給単価、アクセスコード長を保存前に検証します。必要に応じて共有レポートにアクセスコードを設定し、URLとは別経路で共有できます。共有レポートのメール自動送付は未接続です。
外部APIは `read:reports` スコープのAPIキーで、共有レポート一覧 `GET /api/external/reports` と単体取得 `GET /api/external/reports/:id` を利用できます。現状は未実装スコープやワイルドカードスコープを受け付けません。APIキー本文はDBに保存せず、作成完了画面で一度だけ表示します。API呼び出し時は `Authorization: Bearer aip_...` または `x-api-key` で送信します。

`chrome-extension/` にはChrome拡張ヘルパーを同梱しています。ページ本文やプロンプト本文を監視せず、ユーザー操作時だけ選択テキストを一時保存し、社内ルール、テンプレート、利用申請、利用ログ、広告表現チェックへ移動する補助導線として使います。

## 追加レポート

admin ダッシュボードでは、初回導入時の設定状況、AI導入成熟度/運用リスク、期間指定の月次AI活用レポート、主要操作の監査ログを確認できます。監査ログはIP/User-Agentと、主要な更新・削除操作の変更前/変更後データを保持します。月次レポートの推定削減コストは `総削減時間 × 時給単価` で計算され、時給単価の初期値は 3000 円です。
