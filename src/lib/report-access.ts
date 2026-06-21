import crypto from "node:crypto";

const REPORT_ACCESS_GRANT_VERSION = "v1";
export const REPORT_ACCESS_GRANT_MAX_AGE_SECONDS = 60 * 60;

function reportAccessSecret() {
  return process.env.REPORT_ACCESS_SECRET || process.env.AUTH_SESSION_SECRET || process.env.SESSION_SECRET || "";
}

function reportAccessKey() {
  return reportAccessSecret() || "development-only-report-access-secret";
}

export function normalizeReportAccessCode(value: FormDataEntryValue | string | null | undefined) {
  return String(value ?? "").trim();
}

export function hashReportAccessCode(value: FormDataEntryValue | string | null | undefined) {
  const code = normalizeReportAccessCode(value);
  if (!code) return null;

  return crypto.createHmac("sha256", reportAccessKey()).update(code).digest("base64url");
}

export function verifyReportAccessCode(accessCodeHash: string | null | undefined, value: string | null | undefined) {
  if (!accessCodeHash) return true;

  const candidate = hashReportAccessCode(value);
  if (!candidate) return false;

  const expectedBuffer = Buffer.from(accessCodeHash);
  const candidateBuffer = Buffer.from(candidate);
  return expectedBuffer.length === candidateBuffer.length && crypto.timingSafeEqual(expectedBuffer, candidateBuffer);
}

export function reportAccessGrantCookieName(shareToken: string) {
  return `ai_saas_report_access_${shareToken.replace(/[^a-zA-Z0-9_-]/g, "")}`;
}

function signReportAccessGrant(shareToken: string, expiresAt: number) {
  return crypto.createHmac("sha256", reportAccessKey()).update(`${shareToken}.${expiresAt}`).digest("base64url");
}

export function createReportAccessGrant(shareToken: string) {
  const expiresAt = Math.floor(Date.now() / 1000) + REPORT_ACCESS_GRANT_MAX_AGE_SECONDS;
  return `${REPORT_ACCESS_GRANT_VERSION}.${expiresAt}.${signReportAccessGrant(shareToken, expiresAt)}`;
}

export function verifyReportAccessGrant(shareToken: string, grant: string | null | undefined) {
  if (!grant) return false;

  const [version, expiresAtText, signature] = grant.split(".");
  const expiresAt = Number(expiresAtText);
  if (version !== REPORT_ACCESS_GRANT_VERSION || !Number.isFinite(expiresAt) || !signature) {
    return false;
  }
  if (expiresAt < Math.floor(Date.now() / 1000)) {
    return false;
  }

  const expected = signReportAccessGrant(shareToken, expiresAt);
  const expectedBuffer = Buffer.from(expected);
  const signatureBuffer = Buffer.from(signature);
  return expectedBuffer.length === signatureBuffer.length && crypto.timingSafeEqual(expectedBuffer, signatureBuffer);
}
