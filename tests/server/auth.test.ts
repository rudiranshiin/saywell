// @vitest-environment node
import { Readable } from "node:stream";
import type { IncomingMessage, ServerResponse } from "node:http";
import { beforeEach, describe, expect, it } from "vitest";
import {
  createSessionToken,
  SESSION_COOKIE_NAME,
  verifySessionToken,
} from "../../server/auth";
import { loginRateLimiter, routeApiRequest } from "../../server/handlers";

interface MockResponseResult {
  status: number;
  headers: Record<string, string | string[]>;
  json: Record<string, unknown>;
}

async function invokeApi(options: {
  method: string;
  url: string;
  body?: unknown;
  cookie?: string;
  ip?: string;
  env?: NodeJS.ProcessEnv;
}): Promise<MockResponseResult> {
  const payload =
    options.body === undefined
      ? ""
      : typeof options.body === "string"
        ? options.body
        : JSON.stringify(options.body);

  const req = Readable.from(payload ? [Buffer.from(payload, "utf8")] : []) as unknown as IncomingMessage;
  req.method = options.method;
  req.url = options.url;
  req.headers = {
    ...(options.cookie ? { cookie: options.cookie } : {}),
    ...(options.ip ? { "x-forwarded-for": options.ip } : {}),
  };
  (req as { socket: { remoteAddress: string } }).socket = {
    remoteAddress: options.ip ?? "127.0.0.1",
  };

  const headers: Record<string, string | string[]> = {};
  let status = 200;
  let rawBody = "";

  const res = {
    get statusCode() {
      return status;
    },
    set statusCode(code: number) {
      status = code;
    },
    setHeader(key: string, value: string | string[]) {
      headers[key.toLowerCase()] = value;
    },
    end(chunk?: string | Buffer) {
      if (chunk) {
        rawBody += typeof chunk === "string" ? chunk : chunk.toString("utf8");
      }
    },
  } as unknown as ServerResponse;

  await routeApiRequest(req, res, options.env);

  return {
    status,
    headers,
    json: rawBody ? (JSON.parse(rawBody) as Record<string, unknown>) : {},
  };
}

const TEST_ENV: NodeJS.ProcessEnv = {
  SAYWELL_PASSCODE: "quiet-sparrow-42",
  SAYWELL_SESSION_SECRET: "0123456789abcdef0123456789abcdef",
  TTS_PROVIDER: "azure",
};

describe("Saywell server auth and security boundaries", () => {
  beforeEach(() => {
    loginRateLimiter.resetAll();
  });

  it("fails closed with 503 when server auth env vars are missing", async () => {
    const res = await invokeApi({
      method: "POST",
      url: "/api/auth/login",
      body: { passcode: "anything" },
      env: {},
    });

    expect(res.status).toBe(503);
    expect(String(res.json.error)).toContain("not configured");
  });

  it("rejects unauthenticated requests to protected AI/audio routes with 401", async () => {
    for (const path of ["/api/transcribe", "/api/coach", "/api/reference-audio", "/api/followup"]) {
      const res = await invokeApi({
        method: "POST",
        url: path,
        body: {},
        env: TEST_ENV,
      });
      expect(res.status).toBe(401);
      expect(res.headers["cache-control"]).toBe("no-store");
    }
  });

  it("rejects wrong passcodes with 401 and enforces 429 lockout after 5 failures", async () => {
    for (let attempt = 0; attempt < 5; attempt += 1) {
      const res = await invokeApi({
        method: "POST",
        url: "/api/auth/login",
        body: { passcode: "wrong-passcode" },
        ip: "203.0.113.10",
        env: TEST_ENV,
      });
      expect(res.status).toBe(401);
    }

    const blocked = await invokeApi({
      method: "POST",
      url: "/api/auth/login",
      body: { passcode: "quiet-sparrow-42" },
      ip: "203.0.113.10",
      env: TEST_ENV,
    });
    expect(blocked.status).toBe(429);
    expect(blocked.headers["retry-after"]).toBeDefined();
  });

  it("sets HttpOnly SameSite=Lax session cookie on valid login and authenticates session", async () => {
    const login = await invokeApi({
      method: "POST",
      url: "/api/auth/login",
      body: { passcode: "quiet-sparrow-42" },
      env: TEST_ENV,
    });

    expect(login.status).toBe(200);
    expect(login.json.authenticated).toBe(true);

    const setCookie = String(login.headers["set-cookie"] ?? "");
    expect(setCookie).toContain(`${SESSION_COOKIE_NAME}=`);
    expect(setCookie).toContain("HttpOnly");
    expect(setCookie).toContain("SameSite=Lax");

    const cookiePair = setCookie.split(";")[0];

    const session = await invokeApi({
      method: "GET",
      url: "/api/auth/session",
      cookie: cookiePair,
      env: TEST_ENV,
    });
    expect(session.status).toBe(200);
    expect(session.json.authenticated).toBe(true);

    const protectedRes = await invokeApi({
      method: "POST",
      url: "/api/coach",
      cookie: cookiePair,
      env: TEST_ENV,
    });
    // Authenticated passes auth guard; without OPENAI_API_KEY in TEST_ENV, /api/coach honestly returns 503 (not 401 or fake 200)
    expect(protectedRes.status).toBe(503);
  });

  it("rejects tampered and expired session tokens", () => {
    const secret = TEST_ENV.SAYWELL_SESSION_SECRET!;
    const now = 1_700_000_000_000;
    const token = createSessionToken(secret, now);

    expect(verifySessionToken(token, secret, now + 1000)).toBe(true);
    expect(verifySessionToken(`${token}tampered`, secret, now + 1000)).toBe(false);
    expect(verifySessionToken(token, secret, now + 8 * 24 * 60 * 60 * 1000)).toBe(false);
  });

  it("clears session cookie on logout", async () => {
    const res = await invokeApi({
      method: "POST",
      url: "/api/auth/logout",
      env: TEST_ENV,
    });
    expect(res.status).toBe(200);
    expect(String(res.headers["set-cookie"])).toContain("Max-Age=0");
  });

  it("returns public health status without leaking secret values", async () => {
    const res = await invokeApi({
      method: "GET",
      url: "/api/health",
      env: {
        ...TEST_ENV,
        OPENAI_API_KEY: "sk-super-secret-value",
        AZURE_SPEECH_KEY: "azure-super-secret",
        AZURE_SPEECH_REGION: "uksouth",
      },
    });
    expect(res.status).toBe(200);
    expect(res.json).toEqual({
      ok: true,
      authConfigured: true,
      openaiConfigured: true,
      ttsProvider: "azure",
      ttsConfigured: true,
    });
    const serialized = JSON.stringify(res.json);
    expect(serialized).not.toContain("sk-super-secret-value");
    expect(serialized).not.toContain("azure-super-secret");
    expect(serialized).not.toContain("quiet-sparrow-42");
  });
});
