CREATE TABLE "ReportSnapshot" (
  "id" TEXT NOT NULL,
  "organizationId" TEXT NOT NULL,
  "title" TEXT NOT NULL,
  "periodStart" TIMESTAMP(3) NOT NULL,
  "periodEnd" TIMESTAMP(3) NOT NULL,
  "hourlyRate" INTEGER NOT NULL DEFAULT 3000,
  "summary" TEXT NOT NULL,
  "metrics" JSONB NOT NULL,
  "breakdowns" JSONB NOT NULL,
  "suggestions" JSONB NOT NULL,
  "shareToken" TEXT NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'published',
  "expiresAt" TIMESTAMP(3),
  "createdById" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,

  CONSTRAINT "ReportSnapshot_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "ReportSnapshot_shareToken_key"
  ON "ReportSnapshot"("shareToken");

CREATE INDEX "ReportSnapshot_organizationId_periodStart_periodEnd_idx"
  ON "ReportSnapshot"("organizationId", "periodStart", "periodEnd");

CREATE INDEX "ReportSnapshot_organizationId_status_createdAt_idx"
  ON "ReportSnapshot"("organizationId", "status", "createdAt");

ALTER TABLE "ReportSnapshot"
  ADD CONSTRAINT "ReportSnapshot_organizationId_fkey"
  FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "ReportSnapshot"
  ADD CONSTRAINT "ReportSnapshot_createdById_fkey"
  FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
