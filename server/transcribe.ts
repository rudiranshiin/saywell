import type { IncomingMessage, ServerResponse } from "node:http";
import { z } from "zod";
import { requireAuth } from "./auth";
import { getClientIp, sendJson } from "./http";
import { SlidingWindowRateLimiter } from "./rateLimit";

// Safely below Vercel Hobby's verified 4.5 MB request-body cap (checked 2026-12-05).
export const MAX_AUDIO_BYTES = Math.floor(3.5 * 1024 * 1024);
export const MIN_AUDIO_BYTES = 100;
const OPENAI_TIMEOUT_MS = 30_000;

const ALLOWED_AUDIO_MIME_TO_EXT: Record<string, string> = {
  "audio/webm": "webm",
  "audio/mp4": "mp4",
  "audio/x-m4a": "m4a",
  "audio/m4a": "m4a",
  "audio/mpeg": "mp3",
  "audio/mp3": "mp3",
  "audio/wav": "wav",
  "audio/x-wav": "wav",
  "audio/ogg": "ogg",
  "audio/flac": "flac",
};

const openAiTranscriptSchema = z.object({
  text: z.string(),
});

export const transcribeRateLimiter = new SlidingWindowRateLimiter(30, 15 * 60 * 1000);

export function normalizeAudioMime(rawContentType: string | undefined): {
  mime: string;
  ext: string;
} | null {
  if (!rawContentType) {
    return null;
  }
  const base = rawContentType.split(";")[0]?.trim().toLowerCase() ?? "";
  const ext = ALLOWED_AUDIO_MIME_TO_EXT[base];
  if (!ext) {
    return null;
  }
  return { mime: base, ext };
}

class BinaryReadError extends Error {
  readonly status: number;

  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

async function readBinaryBody(req: IncomingMessage, maxBytes: number): Promise<Buffer> {
  const preParsed = (req as IncomingMessage & { body?: unknown }).body;
  if (Buffer.isBuffer(preParsed)) {
    if (preParsed.length > maxBytes) {
      throw new BinaryReadError(413, "Recording exceeds the 3.5 MB limit (about 90 seconds).");
    }
    return preParsed;
  }

  const chunks: Buffer[] = [];
  let total = 0;

  for await (const chunk of req) {
    const buf = typeof chunk === "string" ? Buffer.from(chunk, "utf8") : chunk;
    total += buf.length;
    if (total > maxBytes) {
      throw new BinaryReadError(
        413,
        "Recording exceeds the 3.5 MB limit (about 90 seconds). Try a shorter turn or type your response."
      );
    }
    chunks.push(buf);
  }

  return Buffer.concat(chunks);
}

export interface TranscribeOptions {
  env?: NodeJS.ProcessEnv;
  fetchImpl?: typeof fetch;
}

export async function handleTranscribe(
  req: IncomingMessage,
  res: ServerResponse,
  options: TranscribeOptions = {}
): Promise<void> {
  const env = options.env ?? process.env;
  const fetchImpl = options.fetchImpl ?? fetch;

  if (req.method !== "POST") {
    sendJson(res, 405, { error: "Method not allowed." });
    return;
  }

  if (!requireAuth(req, res, env)) {
    return;
  }

  const ip = getClientIp(req);
  const limit = transcribeRateLimiter.check(ip);
  if (!limit.allowed) {
    sendJson(
      res,
      429,
      {
        error: `Transcription rate limit reached. Try again in ${limit.retryAfterSeconds} seconds.`,
      },
      { "Retry-After": String(limit.retryAfterSeconds) }
    );
    return;
  }

  const apiKey = env.OPENAI_API_KEY?.trim();
  if (!apiKey) {
    sendJson(res, 503, {
      error:
        "Transcription is not configured on the server yet. You can still type or edit your response below.",
    });
    return;
  }

  const normalized = normalizeAudioMime(req.headers["content-type"]);
  if (!normalized) {
    sendJson(res, 415, {
      error:
        "Unsupported audio format. Please record in Chrome/Safari (WebM, MP4, WAV, MP3, or OGG) or use Type instead.",
    });
    return;
  }

  let audioBuffer: Buffer;
  try {
    audioBuffer = await readBinaryBody(req, MAX_AUDIO_BYTES);
  } catch (error) {
    if (error instanceof BinaryReadError) {
      sendJson(res, error.status, { error: error.message });
      return;
    }
    sendJson(res, 400, { error: "Could not read audio upload." });
    return;
  }

  if (audioBuffer.length < MIN_AUDIO_BYTES) {
    sendJson(res, 400, {
      error:
        "Recording was empty or too brief to transcribe. Try speaking again or use Type instead.",
    });
    return;
  }

  transcribeRateLimiter.record(ip);

  // Verified 2026-12-05: gpt-transcribe is OpenAI's recommended non-deprecated file transcription model.
  const model = env.OPENAI_TRANSCRIBE_MODEL?.trim() || "gpt-transcribe";

  const form = new FormData();
  const audioBytes = new Uint8Array(audioBuffer);
  const audioBlob = new Blob([audioBytes], { type: normalized.mime });
  form.append("file", audioBlob, `turn.${normalized.ext}`);
  form.append("model", model);
  form.append("language", "en");
  form.append("response_format", "json");

  let upstream: Response;
  try {
    upstream = await fetchImpl("https://api.openai.com/v1/audio/transcriptions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
      },
      body: form,
      signal: AbortSignal.timeout(OPENAI_TIMEOUT_MS),
    });
  } catch (error) {
    const isTimeout =
      error instanceof Error && (error.name === "TimeoutError" || error.name === "AbortError");
    sendJson(res, isTimeout ? 504 : 502, {
      error: isTimeout
        ? "Transcription timed out. Your recording is preserved—retry transcription or type your response."
        : "Could not reach the transcription provider. Your recording is preserved—retry or type your response.",
    });
    return;
  }

  if (!upstream.ok) {
    if (upstream.status === 429) {
      sendJson(res, 429, {
        error:
          "Transcription provider is temporarily rate-limited. Wait a moment and retry, or type your response.",
      });
      return;
    }
    sendJson(res, 502, {
      error: `Transcription service returned an error (HTTP ${upstream.status}). Your recording is preserved—retry or type your response.`,
    });
    return;
  }

  let rawJson: unknown;
  try {
    rawJson = await upstream.json();
  } catch {
    sendJson(res, 502, {
      error:
        "Transcription service returned an unreadable response. Your recording is preserved—retry or type your response.",
    });
    return;
  }

  const parsed = openAiTranscriptSchema.safeParse(rawJson);
  if (!parsed.success) {
    sendJson(res, 502, {
      error:
        "Transcription service returned an unexpected format. Your recording is preserved—retry or type your response.",
    });
    return;
  }

  const transcript = parsed.data.text.trim();
  sendJson(res, 200, {
    transcript,
    isEmpty: transcript.length === 0,
    model,
  });
}
