ALTER TABLE "Organization"
ADD COLUMN "dataRetentionDays" INTEGER NOT NULL DEFAULT 1095,
ADD COLUMN "securityContactEmail" TEXT,
ADD COLUMN "securityNotes" TEXT;
