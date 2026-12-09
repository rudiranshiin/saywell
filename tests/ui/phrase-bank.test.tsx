import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { App } from "../../src/App";
import {
  CONSENT_VERSION,
  loadLocalState,
  saveLocalState,
  serializeExportJson,
  type LocalAppState,
} from "../../src/lib/storage";

const SEEDED_STATE: LocalAppState = {
  preferences: {
    consentAcceptedAt: "2026-12-05T10:00:00.000Z",
    consentVersion: CONSENT_VERSION,
    localOnlyMode: false,
    calibration: {
      comfortLevel: "comfortable-everyday",
      curiosityNote: "Warm refusals and everyday wit",
      updatedAt: "2026-12-05T10:00:00.000Z",
    },
  },
  phrases: [
    {
      id: "p-polished",
      expression: "I’m rather fond of this place.",
      register: "polished",
      originalUserLine: "I like this place.",
      situationLabel: "Joining an unfamiliar table",
      coachingNote: "Adds understated warmth without sounding stiff.",
      savedAt: "2026-12-05T09:00:00.000Z",
      revisitCount: 2,
      lastRevisitedAt: "2026-12-05T11:00:00.000Z",
    },
    {
      id: "p-literary",
      expression: "My weekend is entirely spoken for, I fear.",
      register: "literary",
      originalUserLine: "I am busy this weekend.",
      situationLabel: "Turning down a Friday add-on",
      coachingNote: "Playfully theatrical with friends who enjoy dry humour.",
      socialContextNote: "Can sound arch in a tense work exchange.",
      savedAt: "2026-12-05T10:30:00.000Z",
      revisitCount: 0,
    },
  ],
  activity: [
    {
      id: "act-1",
      completedAt: "2026-12-05T11:30:00.000Z",
      situationId: "friday-addon",
      situationCategory: "Politely disagreeing",
      usedTypingFallback: false,
      didRetry: true,
      didFollowUp: true,
      savedPhraseCount: 2,
    },
  ],
};

function stubAuthenticatedFetch() {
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
      return new Response(JSON.stringify({ error: "unexpected" }), { status: 404 });
    })
  );
}

describe("Slice 04 — Personal Phrase Bank, revisit cues, activity log & data lifecycle", () => {
  beforeEach(() => {
    window.localStorage.clear();
    saveLocalState(SEEDED_STATE);
    stubAuthenticatedFetch();
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it("surfaces the least-recently-revisited phrase as an optional cue and updates revisit count", async () => {
    const user = userEvent.setup();
    render(<App />);

    const cueHeading = await screen.findByText(/optional revisit cue/i);
    const cueSection = cueHeading.closest("section")!;
    // p-literary has revisitCount 0 so it surfaces first
    expect(within(cueSection).getByText(/my weekend is entirely spoken for/i)).toBeInTheDocument();

    await user.click(within(cueSection).getByRole("button", { name: /mark revisited/i }));

    const stored = loadLocalState();
    const updated = stored.phrases.find((p) => p.id === "p-literary");
    expect(updated?.revisitCount).toBe(1);
    expect(updated?.lastRevisitedAt).toBeTruthy();
  });

  it("filters by register, sorts by least-recently-revisited, and deletes a single phrase", async () => {
    const user = userEvent.setup();
    render(<App />);

    await user.click(await screen.findByRole("button", { name: /phrase bank/i }));

    const drawer = screen.getByRole("heading", { name: /saved expressions \(2\)/i }).closest("section")!;
    expect(within(drawer).getByText(/i’m rather fond of this place/i)).toBeInTheDocument();
    expect(within(drawer).getByText(/can sound arch in a tense work exchange/i)).toBeInTheDocument();

    // Filter to Literary only
    await user.click(within(drawer).getByRole("button", { name: /^literary$/i }));
    expect(within(drawer).queryByText(/i’m rather fond of this place/i)).not.toBeInTheDocument();
    expect(within(drawer).getByText(/my weekend is entirely spoken for/i)).toBeInTheDocument();

    // Back to All registers & sort by least recently revisited
    await user.click(within(drawer).getByRole("button", { name: /all registers/i }));
    await user.selectOptions(within(drawer).getByLabelText(/sort/i), "least-revisited");

    const items = within(drawer).getAllByRole("listitem");
    expect(items[0]).toHaveTextContent(/my weekend is entirely spoken for/i);

    // Delete single phrase
    await user.click(
      within(drawer).getByRole("button", {
        name: /delete saved phrase: my weekend is entirely spoken for/i,
      })
    );
    expect(loadLocalState().phrases).toHaveLength(1);
    expect(loadLocalState().phrases[0].id).toBe("p-polished");
  });

  it("shows honest activity log, serializes valid JSON export, and wipes all local data on confirmation", async () => {
    const user = userEvent.setup();

    // Verify JSON export payload structure & honest disclaimer
    const exported = JSON.parse(serializeExportJson(SEEDED_STATE)) as Record<string, unknown>;
    expect(exported.app).toBe("Saywell");
    expect(String(exported.note)).toContain("not a claim of measured speaking improvement");
    expect((exported.phrases as unknown[]).length).toBe(2);

    render(<App />);

    await user.click(await screen.findByRole("button", { name: /privacy & data/i }));
    const drawer = screen.getByRole("heading", { name: /your data controls/i }).closest("section")!;

    expect(within(drawer).getByText(/practice activity \(1 session logged\)/i)).toBeInTheDocument();
    expect(
      within(drawer).getByText(/tracks sessions you practised, not measured speaking improvement/i)
    ).toBeInTheDocument();
    expect(within(drawer).getByText(/politely disagreeing/i)).toBeInTheDocument();

    // Two-step permanent local wipe
    await user.click(within(drawer).getByRole("button", { name: /delete all local data/i }));
    await user.click(within(drawer).getByRole("button", { name: /confirm permanent local wipe/i }));

    const afterWipe = loadLocalState();
    expect(afterWipe.phrases).toHaveLength(0);
    expect(afterWipe.activity).toHaveLength(0);
    expect(afterWipe.preferences.calibration).toBeNull();
    expect(afterWipe.preferences.consentAcceptedAt).toBeNull();
    // Consent gate returns because consent was cleared
    expect(
      await screen.findByRole("heading", { name: /before sending recordings or transcripts/i })
    ).toBeInTheDocument();
  });
});
