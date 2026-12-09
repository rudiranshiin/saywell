import crypto from "node:crypto";
import type { IncomingMessage, ServerResponse } from "node:http";
import { requireAuth } from "./auth";
import { getClientIp, HttpBodyError, readJsonBody, sendJson } from "./http";
import { SlidingWindowRateLimiter } from "./rateLimit";
import {
  followupModelOutputSchema,
  followupRequestSchema,
  type FollowupRequest,
  type FollowupSituationPayload,
} from "./schemas";

const OPENAI_CHAT_URL = "https://api.openai.com/v1/chat/completions";
const DEFAULT_COACH_MODEL = "gpt-5.4-mini";
const UPSTREAM_TIMEOUT_MS = 30_000;

export const followupRateLimiter = new SlidingWindowRateLimiter(20, 10 * 60 * 1000);

const FOLLOWUP_JSON_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: [
    "title",
    "who",
    "tone",
    "goal",
    "brief",
    "partnerLabel",
    "openingLine",
    "transferHint",
  ],
  properties: {
    title: { type: "string" },
    who: { type: "string" },
    tone: { type: "string" },
    goal: { type: "string" },
    brief: { type: "string" },
    partnerLabel: { type: "string" },
    openingLine: { type: "string" },
    transferHint: { type: "string" },
  },
} as const;

const FOLLOWUP_SYSTEM_PROMPT = `You design fresh, realistic everyday British English speaking prompts for Saywell.

GOAL:
Create a DIFFERENT everyday situation—new setting, new conversation partner—so the learner must reuse the same underlying speaking skill spontaneously rather than repeating or memorising their previous answer verbatim.

RULES:
1. Grounded, contemporary British daily life (workplace, neighbours, friends, errands, social gatherings). Never aristocratic, Victorian, or literary pastiche.
2. Original dialogue only—never quote or imitate film or book lines.
3. Keep the brief to 1–2 clear sentences and openingLine to 1–2 natural spoken sentences.
4. In transferHint, briefly remind the learner of the skill they are transferring without handing them a canned script to read.`;

function buildFollowupUserMessage(input: FollowupRequest): string {
  const lines = [
    `Previous situation title: ${input.previousSituation.title}`,
    `Previous category: ${input.previousSituation.categoryLabel}`,
    `Previous goal: ${input.previousSituation.goal}`,
    `Target speaking skill to transfer spontaneously: ${input.skillFocus}`,
    `Previous polished phrasing (do NOT require repeating it verbatim): "${input.learnedExpression}"`,
  ];
  if (input.calibration) {
    lines.push(
      `Optional learner self-calibration: comfort=${input.calibration.comfortLevel}` +
        (input.calibration.curiosityNote ? `; focus="${input.calibration.curiosityNote}"` : "")
    );
  }
  lines.push("Generate a brand-new unseen everyday follow-up situation.");
  return lines.join("\n");
}

export interface FollowupOptions {
  env?: NodeJS.ProcessEnv;
  fetchImpl?: typeof fetch;
  rateLimiter?: SlidingWindowRateLimiter;
}

export async function handleFollowup(
  req: IncomingMessage,
  res: ServerResponse,
  options: FollowupOptions = {}
): Promise<void> {
  const env = options.env ?? process.env;
  const fetchImpl = options.fetchImpl ?? fetch;
  const limiter = options.rateLimiter ?? followupRateLimiter;

  if (req.method !== "POST") {
    sendJson(res, 405, { error: "Method not allowed." });
    return;
  }

  if (!requireAuth(req, res, env)) {
    return;
  }

  const apiKey = env.OPENAI_API_KEY?.trim();
  if (!apiKey) {
    sendJson(res, 503, {
      error:
        "Unseen follow-up generation is unavailable because OPENAI_API_KEY is not configured on the server.",
    });
    return;
  }

  const ip = getClientIp(req);
  const limit = limiter.check(ip);
  if (!limit.allowed) {
    sendJson(
      res,
      429,
      {
        error: `Follow-up rate limit reached. Please wait ${limit.retryAfterSeconds} seconds and try again.`,
      },
      { "Retry-After": String(limit.retryAfterSeconds) }
    );
    return;
  }

  let body: unknown;
  try {
    body = await readJsonBody(req, 16 * 1024);
  } catch (error) {
    if (error instanceof HttpBodyError) {
      sendJson(res, error.status, { error: error.message });
      return;
    }
    sendJson(res, 400, { error: "Invalid JSON request body." });
    return;
  }

  const parsedInput = followupRequestSchema.safeParse(body);
  if (!parsedInput.success) {
    sendJson(res, 400, {
      error: parsedInput.error.issues[0]?.message ?? "Invalid follow-up request.",
    });
    return;
  }

  limiter.record(ip);

  const model = env.OPENAI_COACH_MODEL?.trim() || DEFAULT_COACH_MODEL;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), UPSTREAM_TIMEOUT_MS);

  try {
    const upstream = await fetchImpl(OPENAI_CHAT_URL, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model,
        store: false,
        messages: [
          { role: "system", content: FOLLOWUP_SYSTEM_PROMPT },
          { role: "user", content: buildFollowupUserMessage(parsedInput.data) },
        ],
        response_format: {
          type: "json_schema",
          json_schema: {
            name: "saywell_followup",
            strict: true,
            schema: FOLLOWUP_JSON_SCHEMA,
          },
        },
      }),
      signal: controller.signal,
    });

    const rawText = await upstream.text();
    if (!upstream.ok) {
      if (upstream.status === 429) {
        sendJson(res, 429, {
          error:
            "OpenAI is temporarily rate-limited or over quota while creating a follow-up situation. Please retry shortly.",
        });
        return;
      }
      sendJson(res, 502, {
        error: `Could not generate an unseen follow-up situation (HTTP ${upstream.status}). Please retry.`,
      });
      return;
    }

    let envelope: { choices?: Array<{ message?: { content?: string } }> };
    try {
      envelope = JSON.parse(rawText) as {
        choices?: Array<{ message?: { content?: string } }>;
      };
    } catch {
      sendJson(res, 502, {
        error: "Follow-up generator returned unreadable output. Please retry.",
      });
      return;
    }

    const content = envelope.choices?.[0]?.message?.content;
    if (typeof content !== "string" || !content.trim()) {
      sendJson(res, 502, {
        error: "Follow-up generator returned an empty response. Please retry.",
      });
      return;
    }

    let modelJson: unknown;
    try {
      modelJson = JSON.parse(content);
    } catch {
      sendJson(res, 502, {
        error: "Follow-up generator returned malformed data. Please retry.",
      });
      return;
    }

    const validated = followupModelOutputSchema.safeParse(modelJson);
    if (!validated.success) {
      sendJson(res, 502, {
        error: "Generated follow-up did not match the expected format. Please retry.",
      });
      return;
    }

    const payload: FollowupSituationPayload = {
      id: `followup-${crypto.randomBytes(6).toString("hex")}`,
      category: "unseen-followup",
      categoryLabel: "Unseen follow-up",
      ...validated.data,
      model,
    };

    sendJson(res, 200, payload as unknown as Record<string, unknown>);
  } catch (error) {
    if (error instanceof Error && error.name === "AbortError") {
      sendJson(res, 504, {
        error: "Creating an unseen follow-up timed out. Please retry.",
      });
      return;
    }
    sendJson(res, 502, {
      error: "Could not reach OpenAI to generate an unseen follow-up. Please retry.",
    });
  } finally {
    clearTimeout(timeout);
  }
}
