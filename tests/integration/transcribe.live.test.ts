// @vitest-environment node
/**
 * REAL OpenAI integration test (NOT a mock).
 * Explicitly opt-in so standard `npm test` remains deterministic and $0.
 * Run with: RUN_LIVE_INTEGRATION=1 OPENAI_API_KEY=... npm test -- tests/integration/transcribe.live.test.ts
 */
import { Readable } from "node:stream";
import type { IncomingMessage, ServerResponse } from "node:http";
import { describe, expect, it } from "vitest";
import { createSessionToken, SESSION_COOKIE_NAME } from "../../server/auth";
import { handleTranscribe } from "../../server/transcribe";

function createSilentWav(durationSeconds = 1, sampleRate = 16000): Buffer {
  const numSamples = durationSeconds * sampleRate;
  const dataSize = numSamples * 2;
  const buffer = Buffer.alloc(44 + dataSize);
  buffer.write("RIFF", 0);
  buffer.writeUInt32LE(36 + dataSize, 4);
  buffer.write("WAVE", 8);
  buffer.write("fmt ", 12);
  buffer.writeUInt32LE(16, 16);
  buffer.writeUInt16LE(1, 20);
  buffer.writeUInt16LE(1, 22);
  buffer.writeUInt32LE(sampleRate, 24);
  buffer.writeUInt32LE(sampleRate * 2, 28);
  buffer.writeUInt16LE(2, 32);
  buffer.writeUInt16LE(16, 34);
  buffer.write("data", 36);
  buffer.writeUInt32LE(dataSize, 40);
  return buffer;
}

const runLive = process.env.RUN_LIVE_INTEGRATION === "1" && Boolean(process.env.OPENAI_API_KEY);

describe.skipIf(!runLive)("LIVE OpenAI integration — POST /api/transcribe (gpt-transcribe)", () => {
  it("uploads a real 1-second silent WAV to OpenAI gpt-transcribe and parses the live response", async () => {
    const env: NodeJS.ProcessEnv = {
      ...process.env,
      SAYWELL_PASSCODE: "live-integration-pass",
      SAYWELL_SESSION_SECRET: "0123456789abcdef0123456789abcdef",
    };
    const token = createSessionToken(env.SAYWELL_SESSION_SECRET!);
    const wav = createSilentWav(1);

    const req = Readable.from([wav]) as unknown as IncomingMessage;
    req.method = "POST";
    req.url = "/api/transcribe";
    req.headers = {
      "content-type": "audio/wav",
      cookie: `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}`,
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
      setHeader() {},
      end(chunk?: string | Buffer) {
        if (chunk) {
          raw += typeof chunk === "string" ? chunk : chunk.toString("utf8");
        }
      },
    } as unknown as ServerResponse;

    await handleTranscribe(req, res, { env });
    expect(status).toBe(200);
    const parsed = JSON.parse(raw) as { transcript: string; isEmpty: boolean; model: string };
    expect(typeof parsed.transcript).toBe("string");
    expect(parsed.model).toBe(env.OPENAI_TRANSCRIBE_MODEL?.trim() || "gpt-transcribe");
  });
});
