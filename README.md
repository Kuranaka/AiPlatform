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
- 組織ごとのデータ保持期間 / セキュリティ連絡先設定
- Chrome拡張ヘルパー（監視ではなく、ルール/テンプレート/利用ログへの導線）
- 導入支援パッケージ管理（支援タスク、担当者、期限、進捗）
- テンプレート資産マーケットプレイス（外部販売・決済は未接続）
- AI利用ログ
- 削減時間を含む効果測定ダッシュボード
- admin向けの利用ログ、申請、効果測定、監査ログ、通知送信ログ、決済イベントの CSV 出力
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

DB 接続確認は `GET /api/health/db`、adminのCSV出力は `/api/export/usage-logs`、`/api/export/usage-requests`、`/api/export/effectiveness`、`/api/export/audit-logs`、`/api/export/notification-deliveries`、`/api/export/billing-events` で確認できます。
全ルートには、クリックジャッキングやMIME sniffingを抑える基本セキュリティヘッダーを付与しています。
通知は画面内の「通知」セクションで確認します。
外部通知設定ではメール、Slack、Chatwork、Teams、Webhookの通知先と対象イベントを管理し、通知作成時に送信予定ログを残します。メールは `SMTP_HOST` / `SMTP_PORT` / `SMTP_FROM` / `SMTP_USER` / `SMTP_PASS` などの環境変数でSMTP送信できます。Slack/Teams/Chatwork/Webhookは `secretRef` に対応する環境変数URLへPOSTできます。Webhook系チャネルでは `secretRef` が必須で、DBへURLやトークン本文を保存しません。`NOTIFICATION_DISPATCH_SECRET` を設定すると、cron/ジョブから `POST /api/notifications/dispatch` を実行できます。
組織設定では、owner/admin がデータ保持期間、セキュリティ連絡先メール、運用メモを管理できます。保持期間は30日から3650日の範囲で検証されます。この設定はAI利用申請、利用ログ、広告表現チェック、監査ログ、共有レポートなどの保持方針を組織単位で残す台帳であり、DLPや常時監視を行うものではありません。変更は監査ログに記録されます。`NOTIFICATION_DISPATCH_SECRET` を設定すると、cron/ジョブから `POST /api/reports/retention/expire` をBearerまたは `x-notification-dispatch-secret` で実行し、期限切れまたは組織の保持日数を超えた公開レポートを `expired` にできます。この処理は共有レポートURL/PDF/APIの公開を止めるための失効処理で、利用ログや監査ログを物理削除しません。

契約/プラン管理では、組織ごとのプラン、契約ステータス、席数、契約期間、支払方法、請求連絡先、外部決済IDの受け皿を管理できます。支払方法はStripe、請求書払い、銀行振込、その他から選べます。手動更新できる契約ステータスと外部決済IDの形式は制限しています。`STRIPE_SECRET_KEY` と `STRIPE_PRICE_STANDARD` などのPrice IDを設定すると、管理画面からStripe Checkoutへ遷移できます。`externalCustomerId` がある契約ではCustomer Portalも開けます。`STRIPE_WEBHOOK_SECRET` を設定するとStripe-Signatureを検証して `POST /api/billing/webhook` で決済イベントを受信し、契約情報へ反映してイベントログを残せます。内部連携用には `BILLING_WEBHOOK_SECRET` と `x-billing-webhook-secret` も利用できます。
SSO/API設定では、OIDC/SAMLの接続情報と外部APIキーのprefix/hash、スコープ、期限、状態を管理できます。OIDCはPKCE S256付きでログイン画面から認証開始し、コールバックでIDトークン署名、issuer、audience、期限、nonce、未検証メールを確認したうえで既存ユーザー照合または対象ドメインのユーザー作成を行います。Google Workspace向けには `/api/auth/google/start` から既存OIDCフローへ入る専用導線もあります。ログイン成功、既存ユーザーのメール/パスワード失敗、設定が特定できるSSO失敗は監査ログに記録します。パスワード、OIDCコード、トークン、シークレット本文は記録しません。SAMLは設定台帳です。シークレット本文はDBに保存せず、SSOの `secretRef` / `certificateRef` には環境変数名またはシークレット名だけを登録します。許可ロールは実在するロール名だけを受け付けます。`NOTIFICATION_DISPATCH_SECRET` を設定すると、cron/ジョブから `POST /api/api-keys/expire` をBearerまたは `x-notification-dispatch-secret` で実行し、期限切れのactive APIキーを `expired` に更新して監査ログへ記録できます。
導入支援パッケージ管理では、初期診断、社内ルール整備、研修、テンプレート展開、月次レビューなどの支援タスクを担当者・期限・進捗つきで管理できます。担当者は同一組織のユーザーに限定され、ステータスや期間も保存時に検証します。
テンプレート資産マーケットプレイスでは、プロンプトテンプレート、社内AI利用ルール、研修、ロードマップを広告会社向け資産として登録し、公開済み資産だけを既存機能へ展開できます。外部販売、決済、公開ストアは未接続です。
月次AI活用レポートでは、指定期間の集計を共有URLつきスナップショットとして保存し、`/reports/[token]/pdf` からPDFをダウンロードできます。共有レポート作成時は対象期間、有効期限、時給単価、アクセスコード長を保存前に検証します。必要に応じて共有レポートにアクセスコードを設定し、URLとは別経路で共有できます。共有レポートは管理画面から手動で失効/再公開でき、失効中は共有URL、PDF、外部APIで閲覧できません。公開URL閲覧、PDFダウンロード、アクセスコード認証の成功/失敗はIP/User-Agentと対象レポートを監査ログへ記録します。アクセスコード本文は記録しません。共有レポート作成時は `monthly_report_created` 通知を作成でき、メールチャネルが有効ならSMTP送信キューに載ります。`NOTIFICATION_DISPATCH_SECRET` を設定すると、cron/ジョブから `POST /api/reports/monthly/generate` をBearerまたは `x-notification-dispatch-secret` で実行し、前月分の共有レポートを自動生成して通知送信まで進められます。同じシークレットで `POST /api/reports/retention/expire` を実行すると、期限切れまたは保持期間超過の公開レポートを失効できます。
外部APIは `read:reports`, `read:clients`, `read:tools`, `read:policies`, `read:templates`, `read:marketplace_assets`, `read:training`, `read:requests`, `read:usage_logs`, `read:metrics`, `read:audit_logs`, `read:billing`, `read:creative_reviews`, `write:requests`, `write:usage_logs`, `write:creative_reviews`, `write:training_completions`, `write:marketplace_installs` スコープのAPIキーで利用できます。`GET /api/external/reports` と `GET /api/external/reports/:id` で共有レポート、`GET /api/external/clients`, `GET /api/external/clients/:id`, `GET /api/external/projects`, `GET /api/external/projects/:id` でクライアント/案件、`GET /api/external/tools`, `GET /api/external/tools/:id` でAIツール台帳、`GET /api/external/policies`, `GET /api/external/policies/:id` で社内AI利用ルール、`GET /api/external/templates` でプロンプトテンプレート、`GET /api/external/marketplace-assets` と `GET /api/external/marketplace-assets/:id` で公開済み資産カタログ、`GET /api/external/training-courses`, `GET /api/external/training-courses/:id`, `GET /api/external/training-completions` で研修と完了状況、`GET /api/external/requests` と `GET /api/external/requests/:id` でAI利用申請ステータス、`GET /api/external/usage-logs` と `GET /api/external/usage-logs/:id` でAI利用ログ、`GET /api/external/metrics` でAI活用KPI、`GET /api/external/audit-logs` で監査ログ、`GET /api/external/billing` で契約/請求状態、`GET /api/external/creative-reviews` と `GET /api/external/creative-reviews/:id` で広告表現チェックを取得できます。`POST /api/external/requests` では組織内ユーザーの申請を作成し、`POST /api/external/usage-logs` では組織内ユーザーの利用ログを登録できます。`POST /api/external/creative-reviews` では広告文、LP、SNS投稿、動画台本、バナーテキストなどをルールベースでチェックして保存できます。`POST /api/external/training-completions` では外部LMSなどから研修完了状況を同期できます。`POST /api/external/marketplace-assets/:id/install` では公開済み資産を既存モデルへ展開できます。申請者/利用者、AIツール、案件、テンプレート、承認済み申請、クライアント、研修対象ユーザー、資産はAPIキーと同じ組織内に限定され、申請作成、レビュー対象ログ、広告表現チェックは既存の通知キューに載ります。広告表現チェックAPIは法的判断ではなく、最終判断は専門担当者が行う前提です。現状は未実装スコープやワイルドカードスコープを受け付けません。APIキー本文はDBに保存せず、作成完了画面で一度だけ表示します。API呼び出し時は `Authorization: Bearer aip_...` または `x-api-key` で送信します。成功した外部API参照/作成/同期/展開は、APIキーprefix、対象リソース、IP/User-Agentを監査ログへ記録します。期限切れキーはリクエスト時に拒否され、その場で `expired` に同期して監査ログへ記録します。失効ジョブでも同じ状態へ整理できます。

`chrome-extension/` にはChrome拡張ヘルパーを同梱しています。ページ本文やプロンプト本文を監視せず、ユーザー操作時だけ選択テキストを一時保存し、社内ルール、テンプレート、利用申請、利用ログ、広告表現チェックへ移動する補助導線として使います。

## 追加レポート

admin ダッシュボードでは、初回導入時の設定状況、AI導入成熟度/運用リスク、期間指定の月次AI活用レポート、主要操作の監査ログを確認できます。監査ログはIP/User-Agentと、主要な更新・削除操作の変更前/変更後データを保持します。月次レポートの推定削減コストは `総削減時間 × 時給単価` で計算され、時給単価の初期値は 3000 円です。
