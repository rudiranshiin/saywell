import type { IncomingMessage, ServerResponse } from "node:http";
import { z } from "zod";
import {
  buildClearSessionCookie,
  buildSessionCookie,
  createSessionToken,
  getAuthConfig,
  isRequestAuthenticated,
  verifyPasscode,
} from "./auth";
import { handleCoach } from "./coach";
import { handleFollowup } from "./followup";
import { handleReferenceAudio } from "./referenceAudio";
import { handleTranscribe } from "./transcribe";
import { getClientIp, HttpBodyError, readJsonBody, sendJson } from "./http";
import { SlidingWindowRateLimiter } from "./rateLimit";

const loginSchema = z.object({
  passcode: z.string().min(1, "Passcode is required.").max(256, "Passcode is too long."),
});

export const loginRateLimiter = new SlidingWindowRateLimiter(5, 15 * 60 * 1000);

export function getPublicHealth(env: NodeJS.ProcessEnv = process.env) {
  const ttsProvider = env.TTS_PROVIDER === "kokoro" ? "kokoro" : "azure";
  const authConfigured = getAuthConfig(env) !== null;
  const openaiConfigured = Boolean(env.OPENAI_API_KEY?.trim());
  const ttsConfigured =
    ttsProvider === "kokoro"
      ? Boolean(env.KOKORO_BASE_URL?.trim())
      : Boolean(env.AZURE_SPEECH_KEY?.trim() && env.AZURE_SPEECH_REGION?.trim());

  return {
    ok: true,
    authConfigured,
    openaiConfigured,
    ttsProvider,
    ttsConfigured,
  };
}

export async function handleHealth(
  req: IncomingMessage,
  res: ServerResponse,
  env: NodeJS.ProcessEnv = process.env
): Promise<void> {
  if (req.method !== "GET") {
    sendJson(res, 405, { error: "Method not allowed." });
    return;
  }
  sendJson(res, 200, getPublicHealth(env));
}

export async function handleSession(
  req: IncomingMessage,
  res: ServerResponse,
  env: NodeJS.ProcessEnv = process.env
): Promise<void> {
  if (req.method !== "GET") {
    sendJson(res, 405, { error: "Method not allowed." });
    return;
  }
  const config = getAuthConfig(env);
  if (!config) {
    sendJson(res, 200, { authenticated: false, authConfigured: false });
    return;
  }
  sendJson(res, 200, {
    authenticated: isRequestAuthenticated(req, env),
    authConfigured: true,
  });
}

export async function handleLogin(
  req: IncomingMessage,
  res: ServerResponse,
  env: NodeJS.ProcessEnv = process.env
): Promise<void> {
  if (req.method !== "POST") {
    sendJson(res, 405, { error: "Method not allowed." });
    return;
  }

  const config = getAuthConfig(env);
  if (!config) {
    sendJson(res, 503, {
      error: "Server authentication is not configured. Set SAYWELL_PASSCODE and SAYWELL_SESSION_SECRET in your server environment.",
    });
    return;
  }

  const ip = getClientIp(req);
  const limit = loginRateLimiter.check(ip);
  if (!limit.allowed) {
    sendJson(
      res,
      429,
      {
        error: `Too many failed passcode attempts. Try again in ${limit.retryAfterSeconds} seconds.`,
      },
      { "Retry-After": String(limit.retryAfterSeconds) }
    );
    return;
  }

  let body: unknown;
  try {
    body = await readJsonBody(req);
  } catch (error) {
    if (error instanceof HttpBodyError) {
      sendJson(res, error.status, { error: error.message });
      return;
    }
    sendJson(res, 400, { error: "Invalid request body." });
    return;
  }

  const parsed = loginSchema.safeParse(body);
  if (!parsed.success) {
    sendJson(res, 400, { error: parsed.error.issues[0]?.message ?? "Passcode is required." });
    return;
  }

  if (!verifyPasscode(parsed.data.passcode, config.passcode)) {
    loginRateLimiter.record(ip);
    sendJson(res, 401, { error: "Passcode not recognised. Please try again." });
    return;
  }

  loginRateLimiter.clear(ip);
  const token = createSessionToken(config.sessionSecret);
  sendJson(
    res,
    200,
    { authenticated: true },
    { "Set-Cookie": buildSessionCookie(token, config.isProduction) }
  );
}

export async function handleLogout(
  req: IncomingMessage,
  res: ServerResponse,
  env: NodeJS.ProcessEnv = process.env
): Promise<void> {
  if (req.method !== "POST") {
    sendJson(res, 405, { error: "Method not allowed." });
    return;
  }
  const isProduction = env.NODE_ENV === "production" || env.VERCEL === "1";
  sendJson(
    res,
    200,
    { authenticated: false },
    { "Set-Cookie": buildClearSessionCookie(isProduction) }
  );
}

export async function routeApiRequest(
  req: IncomingMessage,
  res: ServerResponse,
  env: NodeJS.ProcessEnv = process.env
): Promise<void> {
  const pathname = (req.url ?? "/").split("?")[0];

  switch (pathname) {
    case "/api/health":
      await handleHealth(req, res, env);
      return;
    case "/api/auth/session":
      await handleSession(req, res, env);
      return;
    case "/api/auth/login":
      await handleLogin(req, res, env);
      return;
    case "/api/auth/logout":
      await handleLogout(req, res, env);
      return;
    case "/api/transcribe":
      await handleTranscribe(req, res, { env });
      return;
    case "/api/coach":
      await handleCoach(req, res, { env });
      return;
    case "/api/reference-audio":
      await handleReferenceAudio(req, res, { env });
      return;
    case "/api/followup":
      await handleFollowup(req, res, { env });
      return;
    default:
      sendJson(res, 404, { error: "API route not found." });
  }
}
