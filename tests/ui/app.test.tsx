import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { App } from "../../src/App";

function mockJsonResponse(body: Record<string, unknown>, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

describe("Saywell Slice 01 UI — auth gate, explicit consent, and local controls", () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("shows passcode unlock screen when unauthenticated and unlocks into explicit consent gate", async () => {
    const user = userEvent.setup();
    vi.spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
      const url = typeof input === "string" ? input : input.toString();
      if (url === "/api/auth/session") {
        return mockJsonResponse({ authenticated: false, authConfigured: true });
      }
      if (url === "/api/health") {
        return mockJsonResponse({
          ok: true,
          authConfigured: true,
          openaiConfigured: true,
          ttsProvider: "azure",
          ttsConfigured: true,
        });
      }
      if (url === "/api/auth/login" && init?.method === "POST") {
        const parsed = JSON.parse(String(init.body)) as { passcode: string };
        if (parsed.passcode !== "valid-pass") {
          return mockJsonResponse({ error: "Passcode not recognised. Please try again." }, 401);
        }
        return mockJsonResponse({ authenticated: true });
      }
      return mockJsonResponse({ error: "Not found" }, 404);
    });

    render(<App />);

    const input = await screen.findByLabelText(/passcode/i);
    await user.type(input, "wrong");
    await user.click(screen.getByRole("button", { name: /unlock studio/i }));
    expect(await screen.findByText(/passcode not recognised/i)).toBeInTheDocument();

    await user.clear(input);
    await user.type(input, "valid-pass");
    await user.click(screen.getByRole("button", { name: /unlock studio/i }));

    // Must show explicit privacy & retention disclosure before entering studio
    expect(
      await screen.findByRole("heading", { name: /before sending recordings or transcripts/i })
    ).toBeInTheDocument();
    expect(screen.getByText(/no persistent raw-audio storage/i)).toBeInTheDocument();
    expect(screen.getByText(/30 days/i)).toBeInTheDocument();
    expect(screen.getByText(/microsoft azure ai speech free f0/i)).toBeInTheDocument();

    await user.click(
      screen.getByRole("button", { name: /i understand — enable external speech & coaching/i })
    );

    expect(
      await screen.findByRole("heading", { name: /turning down a friday add-on/i })
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /start recording/i })).toBeEnabled();
  });

  it("supports staying local-only, switching situations, optional calibration, and wiping local data", async () => {
    const user = userEvent.setup();
    vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
      const url = typeof input === "string" ? input : input.toString();
      if (url === "/api/auth/session") {
        return mockJsonResponse({ authenticated: true, authConfigured: true });
      }
      if (url === "/api/health") {
        return mockJsonResponse({
          ok: true,
          authConfigured: true,
          openaiConfigured: false,
          ttsProvider: "azure",
          ttsConfigured: false,
        });
      }
      return mockJsonResponse({ authenticated: false });
    });

    render(<App />);

    await user.click(await screen.findByRole("button", { name: /stay local-only/i }));

    expect(await screen.findByText(/local-only mode active/i)).toBeInTheDocument();

    // Switch situation and verify Scene Cue updates
    await user.click(screen.getByRole("button", { name: /telling a story/i }));
    expect(
      screen.getByRole("heading", { name: /recounting a chaotic train journey/i })
    ).toBeInTheDocument();

    // Open optional calibration and save locally
    await user.click(screen.getByRole("button", { name: /calibration/i }));
    await user.click(screen.getByRole("button", { name: /save calibration locally/i }));
    expect(await screen.findByText(/optional calibration saved/i)).toBeInTheDocument();

    // Open Privacy & data drawer and delete all local data -> returns to ConsentGate
    await user.click(screen.getByRole("button", { name: /privacy & data/i }));
    await user.click(screen.getByRole("button", { name: /delete all local data/i }));
    await user.click(screen.getByRole("button", { name: /confirm permanent local wipe/i }));

    await waitFor(() => {
      expect(
        screen.getByRole("heading", { name: /before sending recordings or transcripts/i })
      ).toBeInTheDocument();
    });
  });
});
