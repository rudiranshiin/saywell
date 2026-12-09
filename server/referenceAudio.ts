import type { IncomingMessage, ServerResponse } from "node:http";
import { requireAuth } from "./auth";
import { getClientIp, HttpBodyError, readJsonBody, sendJson } from "./http";
import { SlidingWindowRateLimiter } from "./rateLimit";
import {
  AZURE_EN_GB_VOICES,
  KOKORO_EN_GB_VOICES,
  referenceAudioRequestSchema,
} from "./schemas";

const UPSTREAM_TIMEOUT_MS = 25_000;
const AZURE_REGION_PATTERN = /^[a-z0-9-]{2,32}$/i;

export const referenceAudioRateLimiter = new SlidingWindowRateLimiter(30, 10 * 60 * 1000);

export function escapeXml(text: string): string {
  return text
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&apos;");
}

export function buildAzureSsml(text: string, voice: string): string {
  const escaped = escapeXml(text);
  return `<speak version='1.0' xml:lang='en-GB'><voice xml:lang='en-GB' name='${voice}'>${escaped}</voice></speak>`;
}

export interface ReferenceAudioOptions {
  env?: NodeJS.ProcessEnv;
  fetchImpl?: typeof fetch;
  rateLimiter?: SlidingWindowRateLimiter;
}

export async function handleReferenceAudio(
  req: IncomingMessage,
  res: ServerResponse,
  options: ReferenceAudioOptions = {}
): Promise<void> {
  const env = options.env ?? process.env;
  const fetchImpl = options.fetchImpl ?? fetch;
  const limiter = options.rateLimiter ?? referenceAudioRateLimiter;

  if (req.method !== "POST") {
    sendJson(res, 405, { error: "Method not allowed." });
    return;
  }

  if (!requireAuth(req, res, env)) {
    return;
  }

  const ip = getClientIp(req);
  const limit = limiter.check(ip);
  if (!limit.allowed) {
    sendJson(
      res,
      429,
      {
        error: `Reference audio rate limit reached. Please wait ${limit.retryAfterSeconds} seconds and try again.`,
      },
      { "Retry-After": String(limit.retryAfterSeconds) }
    );
    return;
  }

  let body: unknown;
  try {
    body = await readJsonBody(req, 8 * 1024);
  } catch (error) {
    if (error instanceof HttpBodyError) {
      sendJson(res, error.status, { error: error.message });
      return;
    }
    sendJson(res, 400, { error: "Invalid JSON request body." });
    return;
  }

  const parsed = referenceAudioRequestSchema.safeParse(body);
  if (!parsed.success) {
    sendJson(res, 400, {
      error: parsed.error.issues[0]?.message ?? "Invalid reference audio request.",
    });
    return;
  }

  const provider = env.TTS_PROVIDER === "kokoro" ? "kokoro" : "azure";
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), UPSTREAM_TIMEOUT_MS);

  try {
    if (provider === "kokoro") {
      const baseUrlRaw = env.KOKORO_BASE_URL?.trim();
      if (!baseUrlRaw) {
        sendJson(res, 503, {
          error:
            "Local Kokoro reference audio is not configured. Set KOKORO_BASE_URL in your server environment or switch TTS_PROVIDER=azure.",
        });
        return;
      }

      let baseUrl: URL;
      try {
        baseUrl = new URL(baseUrlRaw);
        if (baseUrl.protocol !== "http:" && baseUrl.protocol !== "https:") {
          throw new Error("Unsupported protocol");
        }
      } catch {
        sendJson(res, 503, {
          error: "KOKORO_BASE_URL must be a valid http:// or https:// URL.",
        });
        return;
      }

      const defaultVoice = env.KOKORO_VOICE?.trim() || "bf_emma";
      const requestedVoice = parsed.data.voice || defaultVoice;
      if (!(KOKORO_EN_GB_VOICES as readonly string[]).includes(requestedVoice)) {
        sendJson(res, 400, {
          error: `Unsupported Kokoro British voice "${requestedVoice}".`,
        });
        return;
      }

      limiter.record(ip);
      const endpoint = `${baseUrl.toString().replace(/\/+$/, "")}/v1/audio/speech`;
      const upstream = await fetchImpl(endpoint, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          model: "kokoro",
          input: parsed.data.text,
          voice: requestedVoice,
          response_format: "mp3",
          speed: 1.0,
        }),
        signal: controller.signal,
      });

      if (!upstream.ok) {
        sendJson(res, 502, {
          error: `Local Kokoro speech server returned HTTP ${upstream.status}. Check that Kokoro-FastAPI is running.`,
        });
        return;
      }

      const audioBuffer = Buffer.from(await upstream.arrayBuffer());
      if (audioBuffer.length === 0) {
        sendJson(res, 502, {
          error: "Local Kokoro speech server returned empty audio.",
        });
        return;
      }

      res.statusCode = 200;
      res.setHeader("Content-Type", upstream.headers.get("content-type") || "audio/mpeg");
      res.setHeader("Cache-Control", "no-store");
      res.setHeader("X-Saywell-Audio-Source", "ai-generated-reference-audio");
      res.setHeader("X-Saywell-TTS-Provider", "kokoro");
      res.setHeader("X-Saywell-TTS-Voice", requestedVoice);
      res.end(audioBuffer);
      return;
    }

    // Default provider: Microsoft Azure AI Speech Free F0 real-time REST TTS
    const azureKey = env.AZURE_SPEECH_KEY?.trim();
    const azureRegion = env.AZURE_SPEECH_REGION?.trim();
    if (!azureKey || !azureRegion) {
      sendJson(res, 503, {
        error:
          "Reference audio is not configured yet. Set AZURE_SPEECH_KEY and AZURE_SPEECH_REGION (Azure Free F0 tier) on the server—you can still read and practise the written suggestions.",
      });
      return;
    }

    if (!AZURE_REGION_PATTERN.test(azureRegion)) {
      sendJson(res, 503, {
        error: "AZURE_SPEECH_REGION is invalid. Use an Azure region slug such as uksouth.",
      });
      return;
    }

    const defaultVoice = env.AZURE_SPEECH_VOICE?.trim() || "en-GB-SoniaNeural";
    const requestedVoice = parsed.data.voice || defaultVoice;
    if (!(AZURE_EN_GB_VOICES as readonly string[]).includes(requestedVoice)) {
      sendJson(res, 400, {
        error: `Unsupported Azure British voice "${requestedVoice}".`,
      });
      return;
    }

    limiter.record(ip);
    const ssml = buildAzureSsml(parsed.data.text, requestedVoice);
    const endpoint = `https://${azureRegion}.tts.speech.microsoft.com/cognitiveservices/v1`;

    const upstream = await fetchImpl(endpoint, {
      method: "POST",
      headers: {
        "Ocp-Apim-Subscription-Key": azureKey,
        "Content-Type": "application/ssml+xml",
        "X-Microsoft-OutputFormat": "audio-24khz-48kbitrate-mono-mp3",
        "User-Agent": "SaywellStudio",
      },
      body: ssml,
      signal: controller.signal,
    });

    if (!upstream.ok) {
      if (upstream.status === 429) {
        sendJson(res, 429, {
          error:
            "Azure AI Speech free-tier quota or rate limit was reached. You can still read and practise the written suggestions.",
        });
        return;
      }
      if (upstream.status === 401 || upstream.status === 403) {
        sendJson(res, 502, {
          error:
            "Azure AI Speech rejected the server key or region. Check AZURE_SPEECH_KEY and AZURE_SPEECH_REGION.",
        });
        return;
      }
      sendJson(res, 502, {
        error: `Azure AI Speech returned an error (HTTP ${upstream.status}). Please retry.`,
      });
      return;
    }

    const audioBuffer = Buffer.from(await upstream.arrayBuffer());
    if (audioBuffer.length === 0) {
      sendJson(res, 502, {
        error: "Azure AI Speech returned empty audio. Please retry.",
      });
      return;
    }

    res.statusCode = 200;
    res.setHeader("Content-Type", "audio/mpeg");
    res.setHeader("Cache-Control", "no-store");
    res.setHeader("X-Saywell-Audio-Source", "ai-generated-reference-audio");
    res.setHeader("X-Saywell-TTS-Provider", "azure");
    res.setHeader("X-Saywell-TTS-Voice", requestedVoice);
    res.end(audioBuffer);
  } catch (error) {
    if (error instanceof Error && error.name === "AbortError") {
      sendJson(res, 504, {
        error: "Reference audio timed out. Please retry.",
      });
      return;
    }
    sendJson(res, 502, {
      error: "Could not reach the reference-audio provider. Please retry.",
    });
  } finally {
    clearTimeout(timeout);
  }
}
