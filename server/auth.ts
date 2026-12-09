import crypto from "node:crypto";
import type { IncomingMessage, ServerResponse } from "node:http";
import { parseCookies, sendJson } from "./http";

export const SESSION_COOKIE_NAME = "saywell_session";
const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000;

export interface AuthConfig {
  passcode: string;
  sessionSecret: string;
  isProduction: boolean;
}

export function getAuthConfig(env: NodeJS.ProcessEnv = process.env): AuthConfig | null {
  const passcode = env.SAYWELL_PASSCODE?.trim();
  const sessionSecret = env.SAYWELL_SESSION_SECRET?.trim();
  if (!passcode || !sessionSecret || sessionSecret.length < 16) {
    return null;
  }
  const isProduction = env.NODE_ENV === "production" || env.VERCEL === "1";
  return { passcode, sessionSecret, isProduction };
}

function sha256(value: string): Buffer {
  return crypto.createHash("sha256").update(value, "utf8").digest();
}

export function verifyPasscode(candidate: string, expected: string): boolean {
  return crypto.timingSafeEqual(sha256(candidate), sha256(expected));
}

function signPayload(payloadB64: string, secret: string): string {
  return crypto.createHmac("sha256", secret).update(payloadB64).digest("base64url");
}

export function createSessionToken(secret: string, now = Date.now()): string {
  const payload = JSON.stringify({
    sub: "owner",
    iat: now,
    exp: now + SESSION_TTL_MS,
    nonce: crypto.randomBytes(8).toString("hex"),
  });
  const payloadB64 = Buffer.from(payload, "utf8").toString("base64url");
  const signature = signPayload(payloadB64, secret);
  return `${payloadB64}.${signature}`;
}

export function verifySessionToken(
  token: string | undefined,
  secret: string,
  now = Date.now()
): boolean {
  if (!token) {
    return false;
  }
  const parts = token.split(".");
  if (parts.length !== 2) {
    return false;
  }
  const [payloadB64, signature] = parts;
  if (!payloadB64 || !signature) {
    return false;
  }
  const expectedSig = signPayload(payloadB64, secret);
  const sigBuf = Buffer.from(signature, "utf8");
  const expectedBuf = Buffer.from(expectedSig, "utf8");
  if (sigBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(sigBuf, expectedBuf)) {
    return false;
  }
  try {
    const parsed = JSON.parse(Buffer.from(payloadB64, "base64url").toString("utf8")) as {
      sub?: unknown;
      exp?: unknown;
    };
    return parsed.sub === "owner" && typeof parsed.exp === "number" && parsed.exp > now;
  } catch {
    return false;
  }
}

export function buildSessionCookie(token: string, isProduction: boolean): string {
  const maxAgeSeconds = Math.floor(SESSION_TTL_MS / 1000);
  const parts = [
    `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}`,
    "Path=/",
    "HttpOnly",
    "SameSite=Lax",
    `Max-Age=${maxAgeSeconds}`,
  ];
  if (isProduction) {
    parts.push("Secure");
  }
  return parts.join("; ");
}

export function buildClearSessionCookie(isProduction: boolean): string {
  const parts = [
    `${SESSION_COOKIE_NAME}=`,
    "Path=/",
    "HttpOnly",
    "SameSite=Lax",
    "Max-Age=0",
  ];
  if (isProduction) {
    parts.push("Secure");
  }
  return parts.join("; ");
}

export function isRequestAuthenticated(
  req: IncomingMessage,
  env: NodeJS.ProcessEnv = process.env,
  now = Date.now()
): boolean {
  const config = getAuthConfig(env);
  if (!config) {
    return false;
  }
  const cookies = parseCookies(req);
  return verifySessionToken(cookies[SESSION_COOKIE_NAME], config.sessionSecret, now);
}

export function requireAuth(
  req: IncomingMessage,
  res: ServerResponse,
  env: NodeJS.ProcessEnv = process.env,
  now = Date.now()
): boolean {
  const config = getAuthConfig(env);
  if (!config) {
    sendJson(res, 503, {
      error: "Server authentication is not configured. Set SAYWELL_PASSCODE and SAYWELL_SESSION_SECRET.",
    });
    return false;
  }
  if (!isRequestAuthenticated(req, env, now)) {
    sendJson(res, 401, {
      error: "Authentication required. Please unlock Saywell with your passcode.",
    });
    return false;
  }
  return true;
}
