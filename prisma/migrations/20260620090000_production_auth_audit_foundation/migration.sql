-- AlterTable
ALTER TABLE "User" ADD COLUMN "passwordHash" TEXT;

UPDATE "User"
SET "passwordHash" = CASE
  WHEN "password" = 'password'
    THEN 'scrypt:16384:8:1:HRUTkOk58m_uehmlxGFNiw:jBdlQ3R4QhSTYQwzvk66BxmI9R6QIuiTalMl6OaQXeG8qnukRTteoSE8sDLCPmLTYCOAZvT7KHKgSMyAtFRlTw'
  ELSE "password"
END;

ALTER TABLE "User" ALTER COLUMN "passwordHash" SET NOT NULL;
ALTER TABLE "User" DROP COLUMN "password";

-- AlterTable
ALTER TABLE "AuditLog" ADD COLUMN "afterData" JSONB,
ADD COLUMN "beforeData" JSONB,
ADD COLUMN "ipAddress" TEXT,
ADD COLUMN "userAgent" TEXT;
