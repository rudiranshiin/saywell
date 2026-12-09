// @vitest-environment node
import { Readable } from "node:stream";
import type { IncomingMessage, ServerResponse } from "node:http";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createSessionToken, SESSION_COOKIE_NAME } from "../../server/auth";
import {
  buildAzureSsml,
  escapeXml,
  handleReferenceAudio,
  referenceAudioRateLimiter,
} from "../../server/referenceAudio";

const AZURE_ENV: NodeJS.ProcessEnv = {
  SAYWELL_PASSCODE: "quiet-sparrow-42",
  SAYWELL_SESSION_SECRET: "0123456789abcdef0123456789abcdef",
  TTS_PROVIDER: "azure",
  AZURE_SPEECH_KEY: "azure-test-key",
  AZURE_SPEECH_REGION: "uksouth",
};

const KOKORO_ENV: NodeJS.ProcessEnv = {
  SAYWELL_PASSCODE: "quiet-sparrow-42",
  SAYWELL_SESSION_SECRET: "0123456789abcdef0123456789abcdef",
  TTS_PROVIDER: "kokoro",
  KOKORO_BASE_URL: "http://127.0.0.1:8880",
};

function authCookie(): string {
  const token = createSessionToken(AZURE_ENV.SAYWELL_SESSION_SECRET!);
  return `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}`;
}

async function invokeReferenceAudio(options: {
  body?: unknown;
  cookie?: string;
  env?: NodeJS.ProcessEnv;
  fetchImpl?: typeof fetch;
}) {
  const payload = options.body === undefined ? "" : JSON.stringify(options.body);
  const req = Readable.from(payload ? [Buffer.from(payload, "utf8")] : []) as unknown as IncomingMessage;
  req.method = "POST";
  req.url = "/api/reference-audio";
  req.headers = {
    "content-type": "application/json",
    ...(options.cookie ? { cookie: options.cookie } : {}),
  };
  (req as { socket: { remoteAddress: string } }).socket = { remoteAddress: "127.0.0.1" };

  let status = 200;
  const headers: Record<string, string | string[]> = {};
  const chunks: Buffer[] = [];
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
        chunks.push(typeof chunk === "string" ? Buffer.from(chunk, "utf8") : chunk);
      }
    },
  } as unknown as ServerResponse;

  await handleReferenceAudio(req, res, {
    env: options.env ?? AZURE_ENV,
    fetchImpl: options.fetchImpl,
  });

  const bodyBuffer = Buffer.concat(chunks);
  const isJson = String(headers["content-type"] ?? "").includes("application/json");
  return {
    status,
    headers,
    buffer: bodyBuffer,
    json: isJson && bodyBuffer.length > 0 ? (JSON.parse(bodyBuffer.toString("utf8")) as Record<string, unknown>) : {},
  };
}

describe("POST /api/reference-audio (mocked Azure Free F0 & Kokoro adapters)", () => {
  beforeEach(() => {
    referenceAudioRateLimiter.clear("127.0.0.1");
  });

  it("escapes XML special characters to prevent SSML injection", () => {
    const escaped = escapeXml(`Say <break time="5s"/> & 'hello'`);
    expect(escaped).toBe("Say &lt;break time=&quot;5s&quot;/&gt; &amp; &apos;hello&apos;");
    const ssml = buildAzureSsml(`I'm "rather" fond <of> tea & biscuits`, "en-GB-SoniaNeural");
    expect(ssml).not.toContain("<of>");
    expect(ssml).toContain("&lt;of&gt;");
    expect(ssml).toContain("&amp;");
  });

  it("rejects unauthenticated requests with 401", async () => {
    const res = await invokeReferenceAudio({
      body: { text: "I'm rather fond of this place." },
    });
    expect(res.status).toBe(401);
  });

  it("rejects disallowed voice names with 400", async () => {
    const res = await invokeReferenceAudio({
      cookie: authCookie(),
      body: { text: "Hello there.", voice: "en-US-Evil'><break/>" },
    });
    expect(res.status).toBe(400);
  });

  it("returns honest 503 when Azure Speech key/region are missing", async () => {
    const res = await invokeReferenceAudio({
      cookie: authCookie(),
      env: { ...AZURE_ENV, AZURE_SPEECH_KEY: "" },
      body: { text: "I'm rather fond of this place." },
    });
    expect(res.status).toBe(503);
    expect(String(res.json.error)).toContain("AZURE_SPEECH_KEY");
  });

  it("calls Azure Speech REST TTS with XML-escaped SSML and returns labelled MP3", async () => {
    let capturedUrl = "";
    let capturedBody = "";
    const fakeMp3 = Buffer.from([0x49, 0x44, 0x33, 0x03, 0x00, 0x00]);
    const mockFetch = vi.fn(async (url: string | URL | Request, init?: RequestInit) => {
      capturedUrl = String(url);
      capturedBody = String(init?.body ?? "");
      return new Response(fakeMp3, {
        status: 200,
        headers: { "Content-Type": "audio/mpeg" },
      });
    });

    const res = await invokeReferenceAudio({
      cookie: authCookie(),
      body: {
        text: "I'm rather fond of this place & its quiet corners.",
        voice: "en-GB-RyanNeural",
      },
      fetchImpl: mockFetch as unknown as typeof fetch,
    });

    expect(res.status).toBe(200);
    expect(capturedUrl).toBe("https://uksouth.tts.speech.microsoft.com/cognitiveservices/v1");
    expect(capturedBody).toContain("name='en-GB-RyanNeural'");
    expect(capturedBody).toContain("&amp; its quiet corners.");
    expect(res.headers["content-type"]).toBe("audio/mpeg");
    expect(res.headers["x-saywell-audio-source"]).toBe("ai-generated-reference-audio");
    expect(res.headers["x-saywell-tts-provider"]).toBe("azure");
    expect(res.headers["x-saywell-tts-voice"]).toBe("en-GB-RyanNeural");
    expect(res.buffer.equals(fakeMp3)).toBe(true);
  });

  it("supports swapping cleanly to local Kokoro-82M HTTP adapter", async () => {
    let capturedUrl = "";
    let capturedPayload: Record<string, unknown> = {};
    const fakeMp3 = Buffer.from([0x49, 0x44, 0x33, 0x04, 0x00, 0x01]);
    const mockFetch = vi.fn(async (url: string | URL | Request, init?: RequestInit) => {
      capturedUrl = String(url);
      capturedPayload = JSON.parse(String(init?.body)) as Record<string, unknown>;
      return new Response(fakeMp3, {
        status: 200,
        headers: { "Content-Type": "audio/mpeg" },
      });
    });

    const res = await invokeReferenceAudio({
      cookie: authCookie(),
      env: KOKORO_ENV,
      body: { text: "Shall I make it my first job on Monday?", voice: "bm_george" },
      fetchImpl: mockFetch as unknown as typeof fetch,
    });

    expect(res.status).toBe(200);
    expect(capturedUrl).toBe("http://127.0.0.1:8880/v1/audio/speech");
    expect(capturedPayload.model).toBe("kokoro");
    expect(capturedPayload.voice).toBe("bm_george");
    expect(res.headers["x-saywell-tts-provider"]).toBe("kokoro");
    expect(res.headers["x-saywell-tts-voice"]).toBe("bm_george");
  });

  it("maps Azure 429 quota error honestly", async () => {
    const res = await invokeReferenceAudio({
      cookie: authCookie(),
      body: { text: "Hello there." },
      fetchImpl: vi.fn(async () => new Response("quota", { status: 429 })) as unknown as typeof fetch,
    });
    expect(res.status).toBe(429);
    expect(String(res.json.error)).toMatch(/quota|rate limit/i);
  });
});
