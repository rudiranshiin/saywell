// @vitest-environment node
import { Readable } from "node:stream";
import type { IncomingMessage, ServerResponse } from "node:http";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createSessionToken, SESSION_COOKIE_NAME } from "../../server/auth";
import { followupRateLimiter, handleFollowup } from "../../server/followup";

const TEST_ENV: NodeJS.ProcessEnv = {
  SAYWELL_PASSCODE: "quiet-sparrow-42",
  SAYWELL_SESSION_SECRET: "0123456789abcdef0123456789abcdef",
  OPENAI_API_KEY: "sk-test-only",
};

const VALID_REQUEST = {
  previousSituation: {
    id: "friday-addon",
    title: "Turning down a Friday add-on",
    categoryLabel: "Politely disagreeing",
    goal: "Say no without sounding brusque",
  },
  skillFocus: "Warm refusal with a clear alternative",
  learnedExpression: "I’m rather stretched this weekend, I’m afraid.",
};

function authCookie(): string {
  const token = createSessionToken(TEST_ENV.SAYWELL_SESSION_SECRET!);
  return `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}`;
}

async function invokeFollowup(options: {
  body?: unknown;
  cookie?: string;
  env?: NodeJS.ProcessEnv;
  fetchImpl?: typeof fetch;
}) {
  const payload = options.body === undefined ? "" : JSON.stringify(options.body);
  const req = Readable.from(payload ? [Buffer.from(payload, "utf8")] : []) as unknown as IncomingMessage;
  req.method = "POST";
  req.url = "/api/followup";
  req.headers = {
    "content-type": "application/json",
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
      // no-op
    },
    end(chunk?: string | Buffer) {
      if (chunk) {
        raw += typeof chunk === "string" ? chunk : chunk.toString("utf8");
      }
    },
  } as unknown as ServerResponse;

  await handleFollowup(req, res, {
    env: options.env ?? TEST_ENV,
    fetchImpl: options.fetchImpl,
  });

  return {
    status,
    json: raw ? (JSON.parse(raw) as Record<string, unknown>) : {},
  };
}

describe("POST /api/followup (mocked OpenAI)", () => {
  beforeEach(() => {
    followupRateLimiter.clear("127.0.0.1");
  });

  it("rejects unauthenticated requests with 401", async () => {
    const res = await invokeFollowup({ body: VALID_REQUEST });
    expect(res.status).toBe(401);
  });

  it("sends store:false and returns a validated unseen follow-up situation", async () => {
    let capturedBody: Record<string, unknown> = {};
    const mockFetch = vi.fn(async (_url: string | URL | Request, init?: RequestInit) => {
      capturedBody = JSON.parse(String(init?.body)) as Record<string, unknown>;
      return new Response(
        JSON.stringify({
          choices: [
            {
              message: {
                content: JSON.stringify({
                  title: "Declining a last-minute committee spot",
                  who: "A friendly neighbour on the residents' association",
                  tone: "Warm, appreciative, firm",
                  goal: "Decline the full role while offering a smaller hand",
                  brief:
                    "In the hallway after work, a neighbour asks if you can take over as treasurer this month.",
                  partnerLabel: "Your neighbour says:",
                  openingLine:
                    "We’re short a treasurer—would you fancy taking it on before Thursday’s meeting?",
                  transferHint:
                    "Reuse a warm refusal paired with a smaller, concrete alternative.",
                }),
              },
            },
          ],
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      );
    });

    const res = await invokeFollowup({
      cookie: authCookie(),
      body: VALID_REQUEST,
      fetchImpl: mockFetch as unknown as typeof fetch,
    });

    expect(res.status).toBe(200);
    expect(capturedBody.store).toBe(false);
    expect(String(res.json.id)).toMatch(/^followup-/);
    expect(res.json.title).toBe("Declining a last-minute committee spot");
    expect(res.json.categoryLabel).toBe("Unseen follow-up");
  });

  it("rejects malformed OpenAI JSON cleanly with 502", async () => {
    const res = await invokeFollowup({
      cookie: authCookie(),
      body: VALID_REQUEST,
      fetchImpl: vi.fn(
        async () =>
          new Response(JSON.stringify({ choices: [{ message: { content: "not-json" } }] }), {
            status: 200,
          })
      ) as unknown as typeof fetch,
    });
    expect(res.status).toBe(502);
  });
});
