# AI Enablement Cloud

広告会社向けの「生成AI導入・運用定着SaaS」MVPです。AI監視やDLPではなく、ChatGPT、Claude、Gemini、画像生成AIなどを安全に導入し、社内ルール、業務別テンプレート、利用申請、承認、利用ログ、効果測定までを一通り回すための業務アプリです。

## 主な機能

- メール/パスワード認証
- 組織、ユーザー、admin/member ロール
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
- AI利用ログ
- 削減時間を含む効果測定ダッシュボード
- 利用ログ、申請、効果測定の CSV 出力
- admin向けAI導入セットアップ進捗
- AI導入診断レポート
- 月次AI活用レポート
- 承認済み申請からの利用ログ作成
- 簡易監査ログ

## デモログイン

```text
admin@example.com / password
member@example.com / password
```

admin は全機能を利用できます。member は自分の申請・ログ作成、ルール/ツール/テンプレート/研修閲覧、研修ステータス更新ができます。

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

DB 接続確認は `GET /api/health/db`、CSV は `/api/export/usage-logs`、`/api/export/usage-requests`、`/api/export/effectiveness` で確認できます。

## 追加レポート

admin ダッシュボードでは、初回導入時の設定状況、AI導入成熟度/運用リスク、期間指定の月次AI活用レポート、主要操作の監査ログを確認できます。月次レポートの推定削減コストは `総削減時間 × 時給単価` で計算され、時給単価の初期値は 3000 円です。
