CREATE TABLE "SsoSetting" (
  "id" TEXT NOT NULL,
  "organizationId" TEXT NOT NULL,
  "providerType" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "enabled" BOOLEAN NOT NULL DEFAULT false,
  "enforced" BOOLEAN NOT NULL DEFAULT false,
  "domain" TEXT NOT NULL,
  "issuer" TEXT,
  "ssoUrl" TEXT,
  "clientId" TEXT,
  "secretRef" TEXT,
  "certificateRef" TEXT,
  "allowedRoles" TEXT NOT NULL DEFAULT 'MEMBER',
  "notes" TEXT NOT NULL DEFAULT '',
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,

  CONSTRAINT "SsoSetting_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "ApiKey" (
  "id" TEXT NOT NULL,
  "organizationId" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "keyPrefix" TEXT NOT NULL,
  "keyHash" TEXT NOT NULL,
  "scopes" TEXT NOT NULL DEFAULT 'read:reports',
  "status" TEXT NOT NULL DEFAULT 'active',
  "lastUsedAt" TIMESTAMP(3),
  "expiresAt" TIMESTAMP(3),
  "createdById" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,

  CONSTRAINT "ApiKey_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "SsoSetting_organizationId_providerType_enabled_idx"
  ON "SsoSetting"("organizationId", "providerType", "enabled");

CREATE UNIQUE INDEX "ApiKey_organizationId_keyPrefix_key"
  ON "ApiKey"("organizationId", "keyPrefix");

CREATE INDEX "ApiKey_organizationId_status_idx"
  ON "ApiKey"("organizationId", "status");

ALTER TABLE "SsoSetting"
  ADD CONSTRAINT "SsoSetting_organizationId_fkey"
  FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "ApiKey"
  ADD CONSTRAINT "ApiKey_organizationId_fkey"
  FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "ApiKey"
  ADD CONSTRAINT "ApiKey_createdById_fkey"
  FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

INSERT INTO "SsoSetting" (
  "id",
  "organizationId",
  "providerType",
  "name",
  "enabled",
  "enforced",
  "domain",
  "issuer",
  "ssoUrl",
  "clientId",
  "secretRef",
  "certificateRef",
  "allowedRoles",
  "notes",
  "updatedAt"
)
SELECT
  'sso_oidc_' || "Organization"."id",
  "Organization"."id",
  'oidc',
  'OIDC / Google Workspace',
  false,
  false,
  'example.com',
  'https://accounts.google.com',
  'https://accounts.google.com/o/oauth2/v2/auth',
  'GOOGLE_WORKSPACE_CLIENT_ID',
  'GOOGLE_WORKSPACE_CLIENT_SECRET',
  NULL,
  'MEMBER',
  '本番拡張用のOIDC設定。クライアントシークレットはsecretRefで参照します。',
  CURRENT_TIMESTAMP
FROM "Organization";

INSERT INTO "SsoSetting" (
  "id",
  "organizationId",
  "providerType",
  "name",
  "enabled",
  "enforced",
  "domain",
  "issuer",
  "ssoUrl",
  "clientId",
  "secretRef",
  "certificateRef",
  "allowedRoles",
  "notes",
  "updatedAt"
)
SELECT
  'sso_saml_' || "Organization"."id",
  "Organization"."id",
  'saml',
  'SAML / Entra ID',
  false,
  false,
  'example.com',
  'https://login.microsoftonline.com/example/saml2',
  'https://login.microsoftonline.com/example/saml2',
  NULL,
  NULL,
  'ENTRA_ID_SAML_CERT',
  'MEMBER',
  '本番拡張用のSAML設定。証明書はcertificateRefで参照します。',
  CURRENT_TIMESTAMP
FROM "Organization";
