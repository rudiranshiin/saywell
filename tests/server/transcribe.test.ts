// @vitest-environment node
import { Readable } from "node:stream";
import type { IncomingMessage, ServerResponse } from "node:http";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createSessionToken, SESSION_COOKIE_NAME } from "../../server/auth";
import {
  handleTranscribe,
  MAX_AUDIO_BYTES,
  normalizeAudioMime,
  transcribeRateLimiter,
} from "../../server/transcribe";

const TEST_ENV: NodeJS.ProcessEnv = {
  SAYWELL_PASSCODE: "quiet-sparrow-42",
  SAYWELL_SESSION_SECRET: "0123456789abcdef0123456789abcdef",
  OPENAI_API_KEY: "sk-test-only",
};

function authCookie(): string {
  const token = createSessionToken(TEST_ENV.SAYWELL_SESSION_SECRET!);
  return `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}`;
}

async function invokeTranscribe(options: {
  method?: string;
  contentType?: string;
  body?: Buffer;
  cookie?: string;
  env?: NodeJS.ProcessEnv;
  fetchImpl?: typeof fetch;
}) {
  const req = Readable.from(options.body ? [options.body] : []) as unknown as IncomingMessage;
  req.method = options.method ?? "POST";
  req.url = "/api/transcribe";
  req.headers = {
    ...(options.contentType ? { "content-type": options.contentType } : {}),
    ...(options.cookie ? { cookie: options.cookie } : {}),
  };
  (req as { socket: { remoteAddress: string } }).socket = { remoteAddress: "127.0.0.1" };

  let status = 200;
  let raw = "";
  const res = {
    get statusCode() {
      return status;
    },
    set statusCode(code: number) {
      status = code;
    },
    setHeader() {
      // no-op for unit harness
    },
    end(chunk?: string | Buffer) {
      if (chunk) {
        raw += typeof chunk === "string" ? chunk : chunk.toString("utf8");
      }
    },
  } as unknown as ServerResponse;

  await handleTranscribe(req, res, {
    env: options.env ?? TEST_ENV,
    fetchImpl: options.fetchImpl,
  });

  return {
    status,
    json: raw ? (JSON.parse(raw) as Record<string, unknown>) : {},
  };
}

describe("POST /api/transcribe (mocked OpenAI provider)", () => {
  beforeEach(() => {
    transcribeRateLimiter.resetAll();
  });

  it("normalizes browser MIME parameters cleanly", () => {
    expect(normalizeAudioMime("audio/webm;codecs=opus")).toEqual({ mime: "audio/webm", ext: "webm" });
    expect(normalizeAudioMime("audio/mp4")).toEqual({ mime: "audio/mp4", ext: "mp4" });
    expect(normalizeAudioMime("text/plain")).toBeNull();
  });

  it("rejects unauthenticated requests with 401", async () => {
    const res = await invokeTranscribe({
      contentType: "audio/webm",
      body: Buffer.alloc(512, 1),
    });
    expect(res.status).toBe(401);
  });

  it("returns 503 honestly when OPENAI_API_KEY is missing", async () => {
    const res = await invokeTranscribe({
      contentType: "audio/webm",
      body: Buffer.alloc(512, 1),
      cookie: authCookie(),
      env: {
        SAYWELL_PASSCODE: TEST_ENV.SAYWELL_PASSCODE,
        SAYWELL_SESSION_SECRET: TEST_ENV.SAYWELL_SESSION_SECRET,
      },
    });
    expect(res.status).toBe(503);
    expect(String(res.json.error)).toContain("not configured");
  });

  it("rejects unsupported MIME types with 415", async () => {
    const res = await invokeTranscribe({
      contentType: "application/pdf",
      body: Buffer.alloc(512, 1),
      cookie: authCookie(),
    });
    expect(res.status).toBe(415);
  });

  it("rejects empty or tiny audio clips with 400", async () => {
    const res = await invokeTranscribe({
      contentType: "audio/webm",
      body: Buffer.alloc(20, 0),
      cookie: authCookie(),
    });
    expect(res.status).toBe(400);
  });

  it("rejects audio larger than 3.5 MB with 413 before calling OpenAI", async () => {
    const mockFetch = vi.fn();
    const res = await invokeTranscribe({
      contentType: "audio/webm",
      body: Buffer.alloc(MAX_AUDIO_BYTES + 1024, 1),
      cookie: authCookie(),
      fetchImpl: mockFetch as unknown as typeof fetch,
    });
    expect(res.status).toBe(413);
    expect(mockFetch).not.toHaveBeenCalled();
  });

  it("sends audio to gpt-transcribe with language=en and returns transcript", async () => {
    let capturedForm: FormData | null = null;
    const mockFetch = vi.fn(async (_url: string | URL | Request, init?: RequestInit) => {
      capturedForm = init?.body as FormData;
      return new Response(
        JSON.stringify({ text: "I’m afraid my weekend is already spoken for." }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      );
    });

    const res = await invokeTranscribe({
      contentType: "audio/webm;codecs=opus",
      body: Buffer.alloc(1024, 7),
      cookie: authCookie(),
      fetchImpl: mockFetch as unknown as typeof fetch,
    });

    expect(res.status).toBe(200);
    expect(res.json).toEqual({
      transcript: "I’m afraid my weekend is already spoken for.",
      isEmpty: false,
      model: "gpt-transcribe",
    });
    expect(capturedForm).not.toBeNull();
    expect(capturedForm!.get("model")).toBe("gpt-transcribe");
    expect(capturedForm!.get("language")).toBe("en");
    expect(capturedForm!.get("response_format")).toBe("json");
  });

  it("flags empty/silence transcripts honestly without inventing text", async () => {
    const mockFetch = vi.fn(async () =>
      new Response(JSON.stringify({ text: "   " }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      })
    );

    const res = await invokeTranscribe({
      contentType: "audio/webm",
      body: Buffer.alloc(512, 0),
      cookie: authCookie(),
      fetchImpl: mockFetch as unknown as typeof fetch,
    });

    expect(res.status).toBe(200);
    expect(res.json).toEqual({
      transcript: "",
      isEmpty: true,
      model: "gpt-transcribe",
    });
  });

  it("surfaces OpenAI 500, 429, and timeout failures honestly without fake transcripts", async () => {
    const error500 = await invokeTranscribe({
      contentType: "audio/webm",
      body: Buffer.alloc(512, 1),
      cookie: authCookie(),
      fetchImpl: vi.fn(async () => new Response("upstream boom", { status: 500 })) as unknown as typeof fetch,
    });
    expect(error500.status).toBe(502);

    const error429 = await invokeTranscribe({
      contentType: "audio/webm",
      body: Buffer.alloc(512, 1),
      cookie: authCookie(),
      fetchImpl: vi.fn(async () => new Response("rate limit", { status: 429 })) as unknown as typeof fetch,
    });
    expect(error429.status).toBe(429);

    const timeout = await invokeTranscribe({
      contentType: "audio/webm",
      body: Buffer.alloc(512, 1),
      cookie: authCookie(),
      fetchImpl: vi.fn(async () => {
        const err = new Error("Aborted");
        err.name = "TimeoutError";
        throw err;
      }) as unknown as typeof fetch,
    });
    expect(timeout.status).toBe(504);
  });
});
