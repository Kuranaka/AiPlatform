# AGENTS.md

このリポジトリは、広告会社向けの「生成AI導入・運用定着SaaS」MVPです。AI監視、DLP、Shadow AI検知ではなく、生成AIの安全な導入、社員教育、社内ルール整備、業務別テンプレート、利用申請、承認、利用ログ、効果測定までを一通り回す業務アプリとして扱ってください。

## 技術構成

- Next.js App Router
- TypeScript
- Tailwind CSS
- shadcn/ui 相当のローカルUIコンポーネント
- Prisma 7
- PostgreSQL
- 認証はローカルDBのメール/パスワード簡易認証

## 重要なドメイン方針

- 広告会社向けの文脈を常に維持すること。
- UI文言や初期データでは、広告文案、LP、SNS投稿、バナー、動画台本、媒体審査、薬機法、景表法、クライアント確認、著作権、肖像権、未公開キャンペーン情報を自然に反映すること。
- このSaaSはDLPや監視ツールではない。プロンプト本文の実監視、ブラウザ拡張、AI API連携、Slack連携、SSO、決済、メール通知、PDF出力はMVP範囲外。
- AI活用診断と広告表現チェックはAI APIを使わず、ルールベースで実装すること。
- 広告表現チェックでは法的判断として断定しないこと。「違反です」ではなく「リスクの可能性があります」「確認を推奨します」という補助的な表現にすること。
- 広告表現チェック画面には必ず注意書きを表示すること: 「本機能は法的判断を行うものではありません。最終判断は専門担当者が行ってください。」

## 権限とデータ分離

- ユーザー種別は `ADMIN` と `MEMBER`。
- admin は全機能を利用可能。
- member は自分の申請、利用ログ、広告表現チェックを作成・閲覧できる。ルール、ツール、テンプレート、研修は閲覧中心。
- すべての主要データは `organizationId` で分離すること。
- find/update/delete/create のサーバーアクションでは、必ず `requireUser()` で現在ユーザーを取得し、`organizationId` を検証すること。
- admin 限定操作では `assertAdmin(user.role)` を使うこと。
- member が他ユーザーの申請、ログ、広告表現チェックを編集・削除できないようにすること。

## 主要機能

- 認証
- 組織、ユーザー、ロール
- AI活用診断
- 診断結果からのロードマップ自動生成
- 診断結果に応じた推奨ルール、研修、テンプレート表示
- adminダッシュボードのAI導入セットアップ進捗
- 業務棚卸し
- AI導入ロードマップ
- AIツール台帳
- 社内AI利用ルール
- クライアント/案件管理
- プロンプトテンプレート管理
- 社員研修/完了管理
- AI利用申請
- adminによる承認/却下
- 承認済み申請から利用ログ作成
- AI利用ログ
- 削減時間を含む効果測定ダッシュボード
- 月次AI活用レポート
- 簡易監査ログ
- CSV出力
- 広告表現チェック簡易版

## 広告表現チェック

広告表現チェックはルールベースの簡易検出機能です。

- モデルは `CreativeReview` と `CreativeReviewFinding`。
- 入力項目は `title`, `contentType`, `clientId`, `projectId`, `originalText`。
- `contentType` は `ad_copy`, `lp`, `sns`, `video_script`, `banner_text`, `other`。
- 検出結果には、該当表現、リスクカテゴリ、重要度、理由、修正例、人間レビュー推奨を保存すること。
- 全体リスクは検出結果から `low`, `medium`, `high` で算出すること。
- 高リスクは赤、中リスクは黄色、低リスクは青またはグレーのバッジで表示すること。
- admin は組織内すべてのレビューを閲覧可能。
- member は自分が作成したレビューのみ閲覧可能。
- ステータスは `draft`, `reviewed`, `approved`, `rejected`。
- `humanReviewed` と `reviewerId` はadminレビュー時に更新すること。

## AI活用診断

- 管理者がスコアを手入力する方式ではなく、選択式質問の回答から自動算出する。
- `adoptionScore` は0から100。AI活用が進んでいるほど高い。
- `riskScore` は0から100。ルールや管理が弱いほど高い。
- 診断結果には総合判定、現在の課題、優先対応項目、推奨アクションを自動表示する。
- 診断履歴は保存して過去分を閲覧可能にする。
- 診断結果からロードマップを作成する場合、既存の同名または同種タスクと重複しないようにする。

## Prisma / DB

- Prisma schema は [prisma/schema.prisma](prisma/schema.prisma)。
- マイグレーションは [prisma/migrations](prisma/migrations) に追加する。
- PostgreSQL 接続は `.env` の `DATABASE_URL` を使う。
- Docker Desktopが起動していないと `docker compose up -d` や migration は失敗する。
- Prisma変更後は必ず以下を実行すること。

```bash
npm run prisma:migrate
npm run prisma:generate
```

WindowsのPowerShellで `npm.ps1` が実行ポリシーにより止まる場合は `npm.cmd` を使う。

```powershell
npm.cmd run prisma:migrate
npm.cmd run prisma:generate
```

## 開発コマンド

```bash
npm run dev
npm run lint
npm run build
npm run prisma:migrate
npm run prisma:generate
npm run db:seed
```

PowerShellで詰まる場合:

```powershell
npm.cmd run dev
npm.cmd run lint
npm.cmd run build
```

この環境でCodex側から直接実行する場合は、必要に応じてバンドルNodeを使う。

```powershell
C:\Users\Wataru\.cache\codex-runtimes\codex-primary-runtime\dependencies\node\bin\node.exe .\node_modules\next\dist\bin\next build
C:\Users\Wataru\.cache\codex-runtimes\codex-primary-runtime\dependencies\node\bin\node.exe .\node_modules\eslint\bin\eslint.js
```

## Codex用ローカルサーバー確認手順

この環境では人間の手順ではなく、Codexが画面確認や動作確認を行うための手順として扱う。

まず既存のNextサーバーを確認する。応答が `200` なら新しく起動せず、そのURLを使う。

```powershell
try { (Invoke-WebRequest -Uri http://localhost:3000/login -UseBasicParsing -TimeoutSec 3).StatusCode } catch { $_.Exception.Message }
```

応答がない場合だけ、PowerShellで `npm.cmd` を使って起動する。

```powershell
npm.cmd run dev
```

表示URLは通常以下。

```text
http://localhost:3000
```

Codexのコマンド実行では長時間プロセスがタイムアウト表示になることがある。ログに `Ready` と `Local: http://localhost:3000` が出ていれば起動成功として扱い、Browserで画面確認へ進む。サーバーが維持できない実行環境では、無理にバックグラウンド化を繰り返さず、`npm.cmd run lint` と `npm.cmd run build` で検証し、必要ならユーザーにdev serverの再起動を依頼する。

Codexから直接Next/ESLintを実行する必要がある場合は、バンドルNodeを使ってよい。

```powershell
C:\Users\Wataru\.cache\codex-runtimes\codex-primary-runtime\dependencies\node\bin\node.exe .\node_modules\next\dist\bin\next dev --port 3000
C:\Users\Wataru\.cache\codex-runtimes\codex-primary-runtime\dependencies\node\bin\node.exe .\node_modules\next\dist\bin\next build
C:\Users\Wataru\.cache\codex-runtimes\codex-primary-runtime\dependencies\node\bin\node.exe .\node_modules\eslint\bin\eslint.js
```

`localhost:3000` が使用中か確認する場合:

```powershell
netstat -ano | findstr ":3000"
```

既存のNext dev serverがこのプロジェクトで動いている場合、同一プロジェクトの2つ目のdev serverは拒否されることがある。古いコードが返っている、またはstaleなプロセスが疑われる場合は、既存サーバーを止めてよいかユーザーに確認する。ユーザーがOKした場合だけ停止してから起動し直す。

ユーザーが明示的に許可した場合だけ、既存サーバーまたはstaleなプロセスを停止する。

```powershell
taskkill /PID <PID> /F
```

DBが必要な画面確認やPrisma変更後のみ、PostgreSQLとPrismaを確認する。

```powershell
docker compose up -d
npm.cmd run prisma:migrate
npm.cmd run prisma:generate
```

Docker Desktopが起動していない場合、`docker compose up -d` は `failed to connect to the docker API` のようなエラーになる。この場合はDocker Desktopの起動をユーザーに依頼する。既にPostgreSQLが `localhost:5432` で起動している場合は、Docker起動を省略してよい。

DB待ち受け確認:

```powershell
netstat -ano | findstr ":5432"
```

`npm.cmd run db:seed` は既存データを削除して初期化するため、Codexはユーザー確認なしに実行しない。

## デモログイン

```text
admin@example.com / password
member@example.com / password
```

seed上の表示名は以下。

```text
管理者ユーザー
メンバーユーザー
```

## UI/UX方針

調査した一般的なSaaS/業務アプリUIの原則を、このMVPでは以下のように適用する。

- 複雑な業務アプリなので、状態の可視化を優先する。承認待ち、研修完了率、セットアップ進捗、リスク件数などは、ユーザーが探さなくても現在地を把握できるように表示する。
- 「覚えて操作する」より「見て判断できる」画面にする。フォームには常時見えるラベル、任意表示、補助説明、入力例を置き、placeholderだけに依存しない。
- 空状態は単なる「データがありません」にしない。何が未登録か、なぜ必要か、次にどの操作をすればよいかを短く示す。
- ナビゲーションはロールと実在するセクションに合わせる。memberに存在しないadmin専用リンクを見せない。
- 主要導線は同一セクション内で完結させる。作成、一覧、詳細、編集、削除、レビュー、空状態を近くに置き、ページ遷移を増やさない。
- 業務担当者が繰り返し使うB2B SaaSとして、密度は保つ。過度なヒーロー、装飾カード、説明文の長文化、派手なグラデーションは避ける。
- カードは個別レコード、入力フォーム、モーダル相当のまとまりに限定する。カードの中にさらにカードを入れず、ページ全体を装飾カードの集合にしない。
- 色は意味に使う。高リスクは赤、中リスクは黄色、低リスクは青またはグレーに揃え、色だけでなくラベルでも意味を示す。
- フォームはエラー予防を重視する。数値入力には可能な範囲で `min` / `max` を付け、クライアント、案件、AIツール、テンプレートなど既存マスタとの紐づけを優先する。
- 削除、却下、既存サーバー停止、seed実行など戻しにくい操作は、ユーザー確認または明確な文脈なしに実行しない。
- 画面確認ではデスクトップ幅だけでなく、可能ならモバイル幅でも横スクロール、文字溢れ、ボタンの折り返しを確認する。
- アクセシビリティとして、アイコンだけのボタンには `title` や `aria-hidden` 等を適切に付け、フォーカスリングが見える状態を保つ。
- 広告表現チェックでは補助機能であることを明確にし、法的判断として断定しない。「違反」ではなく「リスクの可能性」「確認を推奨」という文言にする。

## 実装時の注意

- サーバーアクションは [src/app/actions.ts](src/app/actions.ts) に集約されている。
- メイン画面は [src/app/page.tsx](src/app/page.tsx) にセクション単位で実装されている。
- 認証、現在ユーザー取得、ロール検証は [src/lib/auth.ts](src/lib/auth.ts) を使うこと。
- Prisma Client は [src/lib/prisma.ts](src/lib/prisma.ts) を使うこと。各ファイルで新規にPrismaClientを作らないこと。
- CSV出力は [src/app/api/export/[type]/route.ts](src/app/api/export/[type]/route.ts) の既存パターンに合わせること。
- DB接続確認は [src/app/api/health/db/route.ts](src/app/api/health/db/route.ts) を使うこと。
- UIは既存のB2B SaaS管理画面のトーンに合わせること。
- 過度な装飾、ランディングページ風ヒーロー、説明過多なオンボーディング文言は避けること。
- 入力、一覧、詳細、編集、削除、admin/member表示差分を同一セクション内で完結させる既存パターンを優先すること。
- 既存の `Panel`, `Field`, `TextInput`, `TextArea`, `Select`, `DeleteButton`, `StatusBadge` を再利用すること。
- 新しいステータスやリスク表示が既存 `StatusBadge` と意味的に合わない場合は、専用Badge関数を追加すること。
- CRUD追加時は必要に応じて監査ログ `writeAuditLog` を残すこと。
- CSVは既存の `/api/export/[type]` パターンに合わせること。
- 画面文言は原則日本語で統一すること。ロールや内部ステータスなどシステム値だけ英字を許容する。
- 新機能を追加する場合は、一覧、作成、詳細、編集またはレビュー、削除、権限差分、空状態をセットで考えること。
- 入力フォームではクライアント、案件、AIツール、テンプレートなど既存マスタとの紐づけを優先すること。
- member向けの画面では、閲覧できる情報が他ユーザーや他組織に漏れないように `where` 条件を明示すること。

## ドキュメント更新方針

- 実装中に、今後も繰り返し参照すべき仕様、運用ルール、検証手順、既知の落とし穴、設計判断が見つかった場合は、ユーザーに都度確認せず `AGENTS.md` や関連ドキュメントへ自動で追記すること。
- 追記先は、Codex向けの作業ルールや開発時の注意なら `AGENTS.md`、利用者向け説明なら [docs/USER_MANUAL.md](docs/USER_MANUAL.md)、機能仕様や補足資料なら内容に合うドキュメントを選ぶこと。
- ドキュメント更新は実装差分と同じ粒度で簡潔に行い、古い内容と矛盾する場合は古い記述も合わせて更新すること。
- 一時的な調査メモ、今回だけの作業ログ、環境固有の偶発エラーは、再発防止に役立つ場合だけ「既知の落とし穴」や検証手順へ残すこと。

## 新機能追加チェックリスト

新しい業務機能を足す場合は、以下を確認すること。

- Prisma model に `organizationId` を持たせる。
- 必要な `User`, `Organization`, `Client`, `Project` などへのリレーションを追加する。
- migration を作成し、Prisma Client を再生成する。
- server action で `requireUser()` と `organizationId` チェックを行う。
- admin/member の参照範囲を分ける。
- 削除処理を `deleteEntity` に追加する場合は、memberが自分のデータだけ削除できるか、admin専用かを明確にする。
- 重要操作は `writeAuditLog` で監査ログに残す。
- UIには空状態、バッジ、詳細表示、入力例を用意する。
- `npm run lint` と `npm run build` を通す。

## 既知の落とし穴

- `localhost:3000` に既存のNext dev serverが残っていることがある。ユーザーの作業中サーバーを勝手に停止しない。
- Next dev serverが古いコードを返している場合は、ユーザーに再起動を依頼する。
- `next build` 後に `next-env.d.ts` が `.next/dev/types` から `.next/types` へ変わることがある。これは生成副作用なので、必要なければ戻す。
- Docker Desktopが起動していないとPostgreSQLに接続できない。
- `npm run db:seed` は既存データを削除して初期データを入れ直すため、ユーザーのデータがある場合は事前確認すること。
- PowerShellでは `npm` が実行ポリシーで止まることがある。その場合は `npm.cmd` を使う。
- PowerShellの環境変数に `Path` と `PATH` が重複していると `Start-Process` が失敗することがある。
- Prismaのテーブル名は現状モデル名由来のPascalCase。SQL上の名前を勝手にsnake_caseへ変更しない。
- 広告表現チェックの `status` や `overallRiskLevel` は現状Stringで管理している。enum化する場合は既存データとUI表示を同時に調整する。

## 検証

実装後は最低限以下を通すこと。

```bash
npm run lint
npm run build
```

Prisma変更を含む場合は以下も行うこと。

```bash
npm run prisma:migrate
npm run prisma:generate
```

ローカル画面確認時、既に `localhost:3000` にNext dev serverが動いている場合がある。作業中のユーザーサーバーを勝手に停止しないこと。必要なら別ポート、またはユーザーに再起動を依頼すること。

## Git運用

- ユーザーが明示的に依頼した場合だけコミットする。
- 既存の未コミット差分はユーザー作業の可能性があるため、勝手に戻さない。
- `next-env.d.ts` は `next build` により `.next/dev/types` と `.next/types` の参照差分が出ることがある。機能差分でなければコミット対象に含めない。
- 破壊的な `git reset --hard` や `git checkout --` は、ユーザーが明示的に依頼した場合以外は使わない。
