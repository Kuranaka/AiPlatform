import { randomBytes, scryptSync, timingSafeEqual } from "node:crypto";

const SCRYPT_N = 16384;
const SCRYPT_R = 8;
const SCRYPT_P = 1;
const KEY_LENGTH = 64;
const PREFIX = "scrypt";

export function hashPassword(password: string) {
  const salt = randomBytes(16).toString("base64url");
  const key = scryptSync(password, salt, KEY_LENGTH, {
    N: SCRYPT_N,
    r: SCRYPT_R,
    p: SCRYPT_P,
  }).toString("base64url");

  return `${PREFIX}:${SCRYPT_N}:${SCRYPT_R}:${SCRYPT_P}:${salt}:${key}`;
}

export function isPasswordHash(value: string) {
  return value.startsWith(`${PREFIX}:`);
}

export function verifyPassword(password: string, passwordHash: string) {
  const parts = passwordHash.split(":");

  if (parts.length !== 6 || parts[0] !== PREFIX) {
    return false;
  }

  const [, n, r, p, salt, storedKey] = parts;
  const key = scryptSync(password, salt, KEY_LENGTH, {
    N: Number(n),
    r: Number(r),
    p: Number(p),
  });
  const stored = Buffer.from(storedKey, "base64url");

  if (stored.length !== key.length) {
    return false;
  }

  return timingSafeEqual(stored, key);
}
