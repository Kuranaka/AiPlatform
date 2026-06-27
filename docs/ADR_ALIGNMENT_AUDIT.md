# ADR alignment audit

2026-06-22時点の、本番ADR / MVP ADRと現在実装の差分メモです。

参照ADR:

- 本番ADR: https://app.notion.com/p/37fdcc724aef803d81a2d2b7fc02fed6
- MVP ADR: https://app.notion.com/p/37fdcc724aef8038be67ffc45bc627e4

## 方針

本番ADRは、MVP後に本番運用・事業化へ進める場合の段階的な拡張方針です。
現在の実装は、MVP ADRの業務フローを維持しつつ、本番ADRのうち初期SaaS化・Agency Package化に必要な土台を先取りしています。

ただし、AGENTS.mdの現行方針により、AI活用診断と広告表現チェックはAI APIを使わずルールベースで扱います。AI APIによる自動判定、DLP、Shadow AI検知、外部サービスの常時監視は初期の主戦場にしません。

## 達成済み

| ADR項目 | 現在の状態 | 主な根拠 |
| --- | --- | --- |
| PostgreSQL移行 | 実装済み | `prisma/schema.prisma` の provider が `postgresql` |
| 本番認証の土台 | 実装済み | ローカルDB認証、scrypt hash、署名Cookie、OIDC SSO、ログイン成功/失敗監査 |
| 組織・権限管理強化 | 実装済み | `OWNER`, `ADMIN`, `MANAGER`, `REVIEWER`, `MEMBER`, `VIEWER` |
| エンタープライズ運用設定 | 接続土台あり | 組織ごとのデータ保持期間、セキュリティ連絡先、運用メモを管理。期限切れ/保持期間超過の共有レポート失効ジョブと監査ログ記録まで実装 |
| Multi-tenant First | 実装済み | 主要モデルの `organizationId` とサーバーアクションの組織検証 |
| 監査ログ | 実装済み | `AuditLog` と主要CRUD/CSV/承認操作の記録、監査ログ/通知送信ログ/決済イベントCSV出力 |
| 通知機能 | 実装済み | アプリ内通知、外部通知チャネル、送信キュー、SMTP/Webhook送信ジョブ。申請作成/レビュー、高リスク利用ログ、人間レビュー未実施ログ、未完了研修、広告表現チェック、月次レポート作成を通知対象にする |
| 広告表現チェック | 実装済み | `CreativeReview` / `CreativeReviewFinding`、ルールベース検出、注意書き |
| Chrome拡張 | 実装済み | `chrome-extension/` の自己申告・導線ヘルパー |
| 課金・プラン管理 | 実装済み | プラン/契約、支払方法/請求連絡先、Stripe Checkout、Customer Portal、Webhook受信ログ |
| 導入支援パッケージ | 実装済み | `ImplementationPackage` / `ImplementationTask` |
| 高度なレポート | 実装済み | 月次集計、共有URL、アクセスコード、PDF、外部API、公開URL/PDF/API参照監査、アクセスコード成功/失敗監査、手動失効/再公開、cron/ジョブ向け自動生成API、保持期間に基づく共有レポート失効API |
| Template as Asset | 実装済み | `MarketplaceAsset` と既存モデルへの展開 |
| API提供の初期土台 | 実装済み | `read:reports`, `read:clients`, `read:tools`, `read:policies`, `read:templates`, `read:marketplace_assets`, `read:training`, `read:requests`, `read:usage_logs`, `read:metrics`, `read:audit_logs`, `read:billing`, `read:creative_reviews`, `write:requests`, `write:usage_logs`, `write:creative_reviews`, `write:training_completions`, `write:marketplace_installs` スコープの外部API、prefix/hash保存、成功参照/作成/同期/展開の監査ログ、期限切れAPIキー失効ジョブ |

## 意図的に未接続

| ADR項目 | 現在の扱い | 理由 |
| --- | --- | --- |
| AI API連携 | 未接続 | 現行方針では診断・広告表現チェックをルールベースに限定 |
| SAML実ログイン | 未接続 | SAMLは設定台帳。OIDC SSOを先に実装 |
| Googleログイン専用導線 | 接続土台あり | `/api/auth/google/start` からGoogle Workspace OIDC設定を既存PKCE/JWKS検証フローへ接続 |
| テンプレートの外部販売・公開ストア | 未接続 | 現状は組織内資産カタログ |
| 月次レポートの定期メール自動送付 | 接続土台あり | `POST /api/reports/monthly/generate` で前月分の共有レポートを自動生成し、`monthly_report_created` 通知と外部通知キュー送信まで実行可能。実際の起動スケジュールはVercel Cron等の外部ジョブ設定に委ねる |
| DLP/Shadow AI検知 | 未接続 | 本番ADRでも初期主戦場にしない方針 |
| Google Workspace / Microsoft 365常時連携 | 未接続 | 監視ではなく業務定着SaaSとして扱う |

## 直近で解消した差分

- `AGENTS.md` の古い「SSO、決済、メール通知、PDF出力はMVP範囲外」という記述を、現在の実装状態に合わせて更新しました。
- `prisma/seed.ts` の初期データメモから、実装済みのStripe / Chatwork / Teams / OIDC連携を「未接続」「本番拡張」と誤解させる文言を取り除きました。
- 本番ADRのエンタープライズ運用要件に寄せるため、組織設定にデータ保持期間、セキュリティ連絡先、運用メモを追加しました。さらに `POST /api/reports/retention/expire` で、期限切れまたは保持期間超過の共有レポートを失効し、監査ログへ記録できるようにしました。これは共有URL/PDF/APIの公開停止であり、DLP監視や利用ログ/監査ログの物理削除ではありません。
- 外部APIキー運用を本番ADRに寄せるため、`POST /api/api-keys/expire` で期限切れのactiveキーを `expired` に更新し、監査ログへ記録できるようにしました。期限切れキーが実際に使われた場合も、拒否時に `expired` へ同期して監査ログへ記録します。APIキー本文は引き続き保存しません。
- 本番ADRのAPI提供方針に寄せるため、共有レポート参照だけでなく、プロンプトテンプレート参照 `GET /api/external/templates` とAI利用申請ステータス参照 `GET /api/external/requests`, `GET /api/external/requests/:id` を追加しました。各APIは組織境界、スコープ、期限切れAPIキー拒否、成功参照監査ログの既存パターンに従います。
- 外部SaaS/社内システム連携に向けて、AI利用申請作成 `POST /api/external/requests` とAI利用ログ登録 `POST /api/external/usage-logs` を追加しました。申請者/利用者、ツール、案件、テンプレート、承認済み申請はAPIキーと同一組織へ限定し、作成監査ログと既存通知キューへ接続します。
- 本番ADRの広告表現チェックAPI候補に寄せるため、`GET /api/external/creative-reviews`, `GET /api/external/creative-reviews/:id`, `POST /api/external/creative-reviews` を追加しました。AI APIは使わずルールベースで、レスポンスにも「法的判断ではない」注意書きを含めます。組織境界、スコープ、監査ログ、レビュー推奨通知の既存パターンに従います。
- 本番ADRのクライアント/案件連携API候補に寄せるため、`GET /api/external/clients`, `GET /api/external/clients/:id`, `GET /api/external/projects`, `GET /api/external/projects/:id` を追加しました。外部システムが申請作成、利用ログ登録、広告表現チェック作成に使う `clientId` / `projectId` を同一組織内で解決できます。
- 本番ADRのデータ分析/効果測定とM&A Product Metricsに寄せるため、`GET /api/external/usage-logs`, `GET /api/external/usage-logs/:id`, `GET /api/external/metrics` を追加しました。期間指定でAI利用件数、アクティブユーザー、削減時間、推定削減コスト、品質スコア、申請ステータス、研修完了、広告表現チェック、MRR相当の契約指標を外部参照できます。
- 本番ADRの研修機能強化と外部SaaS連携に寄せるため、`GET /api/external/training-courses`, `GET /api/external/training-courses/:id`, `GET /api/external/training-completions`, `POST /api/external/training-completions` を追加しました。外部LMSや社内ポータルから研修コースと完了状況を参照・同期できます。
- 本番ADRのルール整備/AIツール台帳と外部SaaS連携に寄せるため、`GET /api/external/tools`, `GET /api/external/tools/:id`, `GET /api/external/policies`, `GET /api/external/policies/:id` を追加しました。外部ポータルやChrome補助導線から承認済みAIツール、利用条件、社内ルールを参照できます。
- 本番ADRのAuditability / Enterprise / M&A-ready要件に寄せるため、`GET /api/external/audit-logs` と `GET /api/external/billing` を追加しました。外部監査、セキュリティレビュー、契約/請求確認で、監査ログと契約プラン/請求イベントを明示スコープ付きAPIで参照できます。
- 本番ADRのTemplate as Asset要件に寄せるため、`GET /api/external/marketplace-assets`, `GET /api/external/marketplace-assets/:id`, `POST /api/external/marketplace-assets/:id/install` を追加しました。外部販売や組織横断配布は未接続のまま、組織内の公開済み資産カタログを外部連携から参照し、プロンプトテンプレート、社内ルール、研修、ロードマップへ展開できます。

## 完了判定メモ

本番ADRの全Phaseを完全実装するという意味では、AI API連携や外部販売、SAML実ログインなど未接続項目があります。
ただし現在のリポジトリ方針に照らすと、これらは意図的な未接続です。現時点の実装目標は、本番ADRの中心価値である「広告会社向けの生成AI導入・教育・業務定着・効果測定」と、Early SaaS / Agency Packageの土台を満たす状態です。
