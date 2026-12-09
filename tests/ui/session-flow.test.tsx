import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { App } from "../../src/App";
import { CONSENT_VERSION, loadLocalState, saveLocalState } from "../../src/lib/storage";

const MOCK_COACHING = {
  alreadyWorksWell: true,
  encouragement: "Clear and considerate right away—here are a few ways to give it extra ease.",
  registers: {
    everyday: {
      phrase: "I’ve got a full weekend, I’m afraid, but I can take a look first thing Monday.",
      note: "Natural and unforced with a teammate.",
    },
    polished: {
      phrase:
        "I’m rather stretched this weekend, I’m afraid—shall I make it my first job on Monday morning?",
      note: "Warmly firm without over-apologising.",
      meaningShift: "softens",
      meaningShiftNote: "Keeps your clear boundary while sounding collaborative.",
    },
    literary: {
      phrase:
        "My weekend is entirely spoken for, I fear, though I shall turn to it gladly on Monday.",
      socialContext: "Playfully heightened for a colleague who enjoys dry wit.",
      caution: "Can sound arch or sarcastic if the other person is stressed.",
    },
  },
  improvements: [
    {
      title: "Offer Monday straight away",
      explanation: "Pairing a boundary with a clear alternative keeps goodwill intact.",
      examplePhrase: "Shall I make it my first job on Monday morning?",
    },
  ],
  skillFocus: "Warm refusal with a clear alternative",
  suggestedPhrases: [
    {
      expression: "I’m rather stretched this weekend, I’m afraid",
      register: "polished",
      note: "Understated contemporary British refusal.",
    },
  ],
  model: "gpt-5.4-mini",
  disclaimer:
    "Language and phrasing feedback only — based on your transcript, not an assessment of pronunciation or accent.",
};

const MOCK_FOLLOWUP = {
  id: "followup-abc123",
  category: "unseen-followup",
  categoryLabel: "Unseen follow-up",
  title: "Declining a last-minute committee spot",
  who: "A neighbour on the residents' association",
  tone: "Warm, clear, neighbourly",
  goal: "Decline the full role while offering a smaller hand",
  brief: "Your neighbour catches you on the stairs to ask if you can be treasurer.",
  partnerLabel: "Your neighbour says:",
  openingLine: "Would you fancy taking on the treasurer role before Thursday?",
  transferHint: "Offer a warm refusal paired with a smaller, concrete alternative.",
  model: "gpt-5.4-mini",
};

describe("Full 7-step practice session flow (mocked APIs)", () => {
  const originalCreateObjectURL = URL.createObjectURL;
  const originalRevokeObjectURL = URL.revokeObjectURL;

  beforeEach(() => {
    window.localStorage.clear();
    saveLocalState({
      preferences: {
        consentAcceptedAt: "2026-12-05T12:00:00.000Z",
        consentVersion: CONSENT_VERSION,
        localOnlyMode: false,
        calibration: null,
      },
      phrases: [],
      activity: [],
    });
    URL.createObjectURL = vi.fn(() => "blob:mock-reference-audio");
    URL.revokeObjectURL = vi.fn();
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    URL.createObjectURL = originalCreateObjectURL;
    URL.revokeObjectURL = originalRevokeObjectURL;
  });

  it("completes turn -> 3-register coaching -> save phrase -> labelled reference audio -> retry -> unseen follow-up -> activity log", async () => {
    const user = userEvent.setup();

    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL) => {
        const url = String(input);
        if (url === "/api/auth/session") {
          return new Response(JSON.stringify({ authenticated: true, authConfigured: true }), {
            status: 200,
          });
        }
        if (url === "/api/health") {
          return new Response(
            JSON.stringify({
              ok: true,
              authConfigured: true,
              openaiConfigured: true,
              ttsProvider: "azure",
              ttsConfigured: true,
            }),
            { status: 200 }
          );
        }
        if (url === "/api/coach") {
          return new Response(JSON.stringify(MOCK_COACHING), {
            status: 200,
            headers: { "Content-Type": "application/json" },
          });
        }
        if (url === "/api/reference-audio") {
          return new Response(new Uint8Array([0x49, 0x44, 0x33]), {
            status: 200,
            headers: {
              "Content-Type": "audio/mpeg",
              "X-Saywell-Audio-Source": "ai-generated-reference-audio",
              "X-Saywell-TTS-Provider": "azure",
              "X-Saywell-TTS-Voice": "en-GB-SoniaNeural",
            },
          });
        }
        if (url === "/api/followup") {
          return new Response(JSON.stringify(MOCK_FOLLOWUP), {
            status: 200,
            headers: { "Content-Type": "application/json" },
          });
        }
        return new Response(JSON.stringify({ error: "unexpected route" }), { status: 404 });
      })
    );

    render(<App />);

    // Step 1-2: Open clearly labelled typing fallback and submit initial turn
    await user.click(await screen.findByRole("button", { name: /type instead/i }));
    await user.type(
      screen.getByLabelText(/your spoken response/i),
      "Sorry, I am busy this weekend, I can do Monday morning."
    );
    await user.click(screen.getByRole("button", { name: /get coaching/i }));

    // Step 4: Coaching rendered with already-natural badge, Polished register, and language-only disclaimer
    expect(
      await screen.findByText(/already natural · option, not a correction/i)
    ).toBeInTheDocument();
    expect(screen.getByText(/softens your tone/i)).toBeInTheDocument();
    expect(
      screen.getByText(/not an assessment of pronunciation or accent/i)
    ).toBeInTheDocument();

    // Switch to Literary opt-in lens and verify social context + caution appear
    await user.click(screen.getByRole("tab", { name: /literary \(opt-in\)/i }));
    expect(screen.getByText(/when to tread carefully/i)).toBeInTheDocument();
    expect(screen.getByText(/can sound arch or sarcastic/i)).toBeInTheDocument();

    // Step 5: Save a phrase to local phrase bank
    await user.click(screen.getByRole("tab", { name: /^polished$/i }));
    await user.click(screen.getByRole("button", { name: /save this phrasing/i }));
    expect(screen.getByRole("button", { name: /saved to phrase bank/i })).toBeDisabled();
    expect(loadLocalState().phrases).toHaveLength(1);

    // Step 6: Play clearly labelled AI reference audio
    await user.click(screen.getByRole("button", { name: /listen to reference audio/i }));
    expect(
      await screen.findByLabelText(/ai-generated reference audio player/i)
    ).toBeInTheDocument();

    // Step 6b: Retry (Take 2) on the same situation
    await user.click(screen.getByRole("button", { name: /practise again \(retry\)/i }));
    expect(await screen.findByText(/take 2 — practise the same moment aloud/i)).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /type instead/i }));
    await user.type(
      screen.getByLabelText(/your spoken response/i),
      "I’m rather stretched this weekend, shall I make it my first job Monday?"
    );
    await user.click(screen.getByRole("button", { name: /get coaching on take 2/i }));
    expect(await screen.findByText(/coaching on your retry \(take 2\)/i)).toBeInTheDocument();

    // Step 7: Unseen follow-up transfer
    await user.click(screen.getByRole("button", { name: /try an unseen follow-up/i }));
    expect(await screen.findByText(/declining a last-minute committee spot/i)).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /type instead/i }));
    await user.type(
      screen.getByLabelText(/your spoken response/i),
      "I’m rather stretched this term, I’m afraid, though I can help proofread the budget."
    );
    await user.click(screen.getByRole("button", { name: /get follow-up coaching/i }));
    expect(await screen.findByText(/coaching on your unseen follow-up/i)).toBeInTheDocument();

    // Finish & verify honest local activity record
    await user.click(screen.getByRole("button", { name: /complete & log session/i }));
    expect(await screen.findByText(/not a claim of measured speaking improvement/i)).toBeInTheDocument();

    const stored = loadLocalState();
    expect(stored.activity).toHaveLength(1);
    expect(stored.activity[0]).toMatchObject({
      didRetry: true,
      didFollowUp: true,
      usedTypingFallback: true,
      savedPhraseCount: 1,
    });
  });

  it("shows honest error and never fabricates coaching when /api/coach fails", async () => {
    const user = userEvent.setup();

    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL) => {
        const url = String(input);
        if (url === "/api/auth/session") {
          return new Response(JSON.stringify({ authenticated: true, authConfigured: true }), {
            status: 200,
          });
        }
        if (url === "/api/health") {
          return new Response(
            JSON.stringify({
              ok: true,
              authConfigured: true,
              openaiConfigured: true,
              ttsProvider: "azure",
              ttsConfigured: true,
            }),
            { status: 200 }
          );
        }
        if (url === "/api/coach") {
          return new Response(
            JSON.stringify({
              error: "Coaching provider returned an error (HTTP 500). Your transcript is preserved—please retry.",
            }),
            { status: 502 }
          );
        }
        return new Response(JSON.stringify({ error: "unexpected" }), { status: 404 });
      })
    );

    render(<App />);

    await user.click(await screen.findByRole("button", { name: /type instead/i }));
    const input = screen.getByLabelText(/your spoken response/i);
    await user.type(input, "I cannot make it this weekend.");
    await user.click(screen.getByRole("button", { name: /get coaching/i }));

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent(/coaching request failed/i);
    expect(alert).toHaveTextContent(/transcript is preserved/i);
    // Transcript stays intact for retry and no fake coaching appears
    expect(input).toHaveValue("I cannot make it this weekend.");
    expect(screen.queryByRole("tablist", { name: /register lenses/i })).not.toBeInTheDocument();
  });
});
