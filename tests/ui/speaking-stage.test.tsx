import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { SpeakingStage } from "../../src/components/SpeakingStage";

class FakeMediaRecorder {
  static isTypeSupported = vi.fn(() => true);
  static latest: FakeMediaRecorder | null = null;

  state: "inactive" | "recording" = "inactive";
  mimeType = "audio/webm";
  ondataavailable: ((event: BlobEvent) => void) | null = null;
  onstop: (() => void) | null = null;
  onerror: ((event: Event) => void) | null = null;

  constructor() {
    FakeMediaRecorder.latest = this;
  }

  start() {
    this.state = "recording";
  }

  emitChunk(size = 512) {
    const blob = new Blob([new Uint8Array(size).fill(42)], { type: this.mimeType });
    this.ondataavailable?.({ data: blob } as BlobEvent);
  }

  stop() {
    if (this.state === "inactive") {
      return;
    }
    this.state = "inactive";
    this.onstop?.();
  }
}

function createFakeStream() {
  const track = {
    stop: vi.fn(),
    onended: null as (() => void) | null,
  };
  return {
    track,
    stream: {
      getTracks: () => [track],
    } as unknown as MediaStream,
  };
}

describe("SpeakingStage failure paths & transcript editing (mocked browser/API)", () => {
  const originalMediaDevices = navigator.mediaDevices;
  const originalMediaRecorder = globalThis.MediaRecorder;
  const originalCreateObjectURL = URL.createObjectURL;
  const originalRevokeObjectURL = URL.revokeObjectURL;

  beforeEach(() => {
    FakeMediaRecorder.latest = null;
    URL.createObjectURL = vi.fn(() => "blob:mock-take-1");
    URL.revokeObjectURL = vi.fn();
    Object.defineProperty(globalThis, "MediaRecorder", {
      value: FakeMediaRecorder,
      configurable: true,
      writable: true,
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
    Object.defineProperty(navigator, "mediaDevices", {
      value: originalMediaDevices,
      configurable: true,
    });
    Object.defineProperty(globalThis, "MediaRecorder", {
      value: originalMediaRecorder,
      configurable: true,
      writable: true,
    });
    URL.createObjectURL = originalCreateObjectURL;
    URL.revokeObjectURL = originalRevokeObjectURL;
  });

  it("handles microphone denial calmly and opens clearly labelled typing fallback", async () => {
    const user = userEvent.setup();
    const deniedErr = new Error("Permission denied");
    deniedErr.name = "NotAllowedError";
    Object.defineProperty(navigator, "mediaDevices", {
      value: { getUserMedia: vi.fn().mockRejectedValue(deniedErr) },
      configurable: true,
    });

    const onTurnConfirmed = vi.fn();
    render(
      <SpeakingStage
        situationId="friday-addon"
        partnerLabel="Your colleague says:"
        openingLine="Could you review this over the weekend?"
        consented={true}
        onRequestConsent={vi.fn()}
        onStepChange={vi.fn()}
        onTurnConfirmed={onTurnConfirmed}
      />
    );

    await user.click(screen.getByRole("button", { name: /start recording/i }));

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent(/microphone access is blocked/i);
    expect(screen.getByText(/typing fallback · speech unavailable/i)).toBeInTheDocument();

    const textarea = screen.getByLabelText(/your spoken response/i);
    await user.type(textarea, "I’m afraid my weekend is spoken for, how about Monday morning?");
    await user.click(screen.getByRole("button", { name: /confirm transcript for coaching/i }));

    expect(onTurnConfirmed).toHaveBeenCalledWith(
      expect.objectContaining({
        transcript: "I’m afraid my weekend is spoken for, how about Monday morning?",
        usedTypingFallback: true,
      })
    );
  });

  it("handles interrupted recording by stopping mic tracks and preserving partial audio", async () => {
    const user = userEvent.setup();
    const { stream, track } = createFakeStream();
    Object.defineProperty(navigator, "mediaDevices", {
      value: { getUserMedia: vi.fn().mockResolvedValue(stream) },
      configurable: true,
    });
    vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(
        JSON.stringify({ transcript: "Sorry I can’t make it", isEmpty: false, model: "gpt-transcribe" }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      )
    );

    render(
      <SpeakingStage
        situationId="friday-addon"
        partnerLabel="Your colleague says:"
        openingLine="Could you review this?"
        consented={true}
        onRequestConsent={vi.fn()}
        onStepChange={vi.fn()}
        onTurnConfirmed={vi.fn()}
      />
    );

    await user.click(screen.getByRole("button", { name: /start recording/i }));
    await screen.findByRole("button", { name: /stop recording/i });

    act(() => {
      FakeMediaRecorder.latest!.emitChunk(512);
      track.onended?.();
    });

    expect(track.stop).toHaveBeenCalled();
    expect(await screen.findByText(/recording interrupted/i)).toBeInTheDocument();
    expect(await screen.findByDisplayValue("Sorry I can’t make it")).toBeInTheDocument();
  });

  it("surfaces empty/silence transcripts calmly without inventing words", async () => {
    const user = userEvent.setup();
    const { stream } = createFakeStream();
    Object.defineProperty(navigator, "mediaDevices", {
      value: { getUserMedia: vi.fn().mockResolvedValue(stream) },
      configurable: true,
    });
    vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(
        JSON.stringify({ transcript: "", isEmpty: true, model: "gpt-transcribe" }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      )
    );

    render(
      <SpeakingStage
        situationId="friday-addon"
        partnerLabel="Your colleague says:"
        openingLine="Could you review this?"
        consented={true}
        onRequestConsent={vi.fn()}
        onStepChange={vi.fn()}
        onTurnConfirmed={vi.fn()}
      />
    );

    await user.click(screen.getByRole("button", { name: /start recording/i }));
    act(() => {
      FakeMediaRecorder.latest!.emitChunk(512);
    });
    await user.click(screen.getByRole("button", { name: /stop recording/i }));

    expect(await screen.findByText(/no speech detected in recording/i)).toBeInTheDocument();
    expect(screen.getByRole("textbox", { name: /your transcript/i })).toHaveValue("");
  });

  it("preserves recording on provider failure and allows user to edit transcription mistakes", async () => {
    const user = userEvent.setup();
    const { stream } = createFakeStream();
    Object.defineProperty(navigator, "mediaDevices", {
      value: { getUserMedia: vi.fn().mockResolvedValue(stream) },
      configurable: true,
    });

    const fetchMock = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ error: "Transcription service returned an error (HTTP 500)." }), {
          status: 502,
          headers: { "Content-Type": "application/json" },
        })
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({ transcript: "I can look at it on Munday.", isEmpty: false, model: "gpt-transcribe" }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        )
      );

    const onTurnConfirmed = vi.fn();
    render(
      <SpeakingStage
        situationId="friday-addon"
        partnerLabel="Your colleague says:"
        openingLine="Could you review this?"
        consented={true}
        onRequestConsent={vi.fn()}
        onStepChange={vi.fn()}
        onTurnConfirmed={onTurnConfirmed}
      />
    );

    await user.click(screen.getByRole("button", { name: /start recording/i }));
    act(() => {
      FakeMediaRecorder.latest!.emitChunk(512);
    });
    await user.click(screen.getByRole("button", { name: /stop recording/i }));

    expect(await screen.findByText(/transcription failed/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/replay your recording/i)).toBeInTheDocument();

    // Retry succeeds with a transcription typo, then user corrects it
    await user.click(screen.getByRole("button", { name: /retry transcription/i }));
    const editor = await screen.findByDisplayValue("I can look at it on Munday.");
    await user.clear(editor);
    await user.type(editor, "I can look at it on Monday.");
    await user.click(screen.getByRole("button", { name: /confirm transcript for coaching/i }));

    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(onTurnConfirmed).toHaveBeenCalledWith(
      expect.objectContaining({
        transcript: "I can look at it on Monday.",
        editedByUser: true,
        originalTranscript: "I can look at it on Munday.",
      })
    );
  });

  it("does not call /api/transcribe when external consent has not been granted", async () => {
    const user = userEvent.setup();
    const { stream } = createFakeStream();
    Object.defineProperty(navigator, "mediaDevices", {
      value: { getUserMedia: vi.fn().mockResolvedValue(stream) },
      configurable: true,
    });
    const fetchMock = vi.spyOn(globalThis, "fetch");

    render(
      <SpeakingStage
        situationId="friday-addon"
        partnerLabel="Your colleague says:"
        openingLine="Could you review this?"
        consented={false}
        onRequestConsent={vi.fn()}
        onStepChange={vi.fn()}
        onTurnConfirmed={vi.fn()}
      />
    );

    await user.click(screen.getByRole("button", { name: /start recording/i }));
    act(() => {
      FakeMediaRecorder.latest!.emitChunk(512);
    });
    await user.click(screen.getByRole("button", { name: /stop recording/i }));

    expect(await screen.findByText(/external transcription paused/i)).toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
