import { createHmac, timingSafeEqual } from "node:crypto";
import { AppError } from "./app-error";

export interface AuthenticatedUser {
  id: number;
  roleId: number;
  role: string;
}

interface JwtPayload extends AuthenticatedUser {
  iat: number;
  exp: number;
}

const EXPIRATION_PATTERN = /^([1-9]\d*)(s|m|h|d)$/;

function getSecret(): string {
  const secret = process.env.JWT_SECRET;
  if (!secret || Buffer.byteLength(secret) < 32
    || secret === "replace-with-a-random-secret-at-least-32-bytes-long") {
    throw AppError.internalServer("JWT_SECRET debe ser propio y tener al menos 32 bytes");
  }
  return secret;
}

export function getTokenExpirationSeconds(): number {
  const configured = process.env.JWT_EXPIRES_IN ?? "1h";
  const match = EXPIRATION_PATTERN.exec(configured);
  if (!match) {
    throw AppError.internalServer("JWT_EXPIRES_IN debe usar un valor como 15m, 1h o 7d");
  }
  const amount = Number(match[1]);
  const multiplier = { s: 1, m: 60, h: 3600, d: 86400 }[match[2] as "s" | "m" | "h" | "d"];
  const seconds = amount * multiplier;
  if (!Number.isSafeInteger(seconds)) {
    throw AppError.internalServer("JWT_EXPIRES_IN excede el límite permitido");
  }
  return seconds;
}

function signature(value: string, secret: string): Buffer {
  return createHmac("sha256", secret).update(value).digest();
}

export function createAccessToken(user: AuthenticatedUser): string {
  const secret = getSecret();
  const now = Math.floor(Date.now() / 1000);
  const payload: JwtPayload = {
    ...user,
    iat: now,
    exp: now + getTokenExpirationSeconds(),
  };
  const header = Buffer.from(JSON.stringify({ alg: "HS256", typ: "JWT" })).toString("base64url");
  const body = Buffer.from(JSON.stringify(payload)).toString("base64url");
  const content = `${header}.${body}`;
  return `${content}.${signature(content, secret).toString("base64url")}`;
}

export function verifyAccessToken(token: string): AuthenticatedUser | null {
  const secret = getSecret();
  const parts = token.split(".");
  if (parts.length !== 3 || parts.some(part => !part)) return null;

  const encodedHeader = parts[0];
  const encodedPayload = parts[1];
  const encodedSignature = parts[2];
  if (!encodedHeader || !encodedPayload || !encodedSignature) return null;
  const content = `${encodedHeader}.${encodedPayload}`;
  const receivedSignature = Buffer.from(encodedSignature, "base64url");
  const expectedSignature = signature(content, secret);
  if (receivedSignature.length !== expectedSignature.length
    || !timingSafeEqual(receivedSignature, expectedSignature)) return null;

  try {
    const header = JSON.parse(Buffer.from(encodedHeader, "base64url").toString("utf8")) as { alg?: unknown; typ?: unknown };
    const payload = JSON.parse(Buffer.from(encodedPayload, "base64url").toString("utf8")) as Partial<JwtPayload>;
    if (header.alg !== "HS256" || header.typ !== "JWT"
      || !Number.isSafeInteger(payload.id) || Number(payload.id) <= 0
      || !Number.isSafeInteger(payload.roleId) || Number(payload.roleId) <= 0
      || typeof payload.role !== "string" || payload.role.length === 0
      || !Number.isSafeInteger(payload.exp) || Number(payload.exp) <= Math.floor(Date.now() / 1000)) {
      return null;
    }
    return { id: Number(payload.id), roleId: Number(payload.roleId), role: payload.role };
  } catch {
    return null;
  }
}
