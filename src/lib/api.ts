export interface HealthStatus {
  ok: boolean;
  authConfigured: boolean;
  openaiConfigured: boolean;
  ttsProvider: "azure" | "kokoro";
  ttsConfigured: boolean;
}

export interface SessionStatus {
  authenticated: boolean;
  authConfigured: boolean;
}

export interface ApiErrorResult {
  ok: false;
  status: number;
  error: string;
}

export interface ApiSuccessResult<T> {
  ok: true;
  status: number;
  data: T;
}

export type ApiResult<T> = ApiSuccessResult<T> | ApiErrorResult;

async function requestJson<T>(url: string, init?: RequestInit): Promise<ApiResult<T>> {
  try {
    const response = await fetch(url, {
      credentials: "same-origin",
      ...init,
      headers: {
        "Content-Type": "application/json",
        ...(init?.headers ?? {}),
      },
    });
    const text = await response.text();
    let parsed: Record<string, unknown> = {};
    if (text) {
      try {
        parsed = JSON.parse(text) as Record<string, unknown>;
      } catch {
        parsed = {};
      }
    }
    if (!response.ok) {
      const errorMessage =
        typeof parsed.error === "string"
          ? parsed.error
          : `Request failed (HTTP ${response.status}).`;
      return { ok: false, status: response.status, error: errorMessage };
    }
    return { ok: true, status: response.status, data: parsed as T };
  } catch {
    return {
      ok: false,
      status: 0,
      error: "Could not reach the Saywell server. Check your connection and try again.",
    };
  }
}

export function fetchHealth(): Promise<ApiResult<HealthStatus>> {
  return requestJson<HealthStatus>("/api/health", { method: "GET" });
}

export function fetchSession(): Promise<ApiResult<SessionStatus>> {
  return requestJson<SessionStatus>("/api/auth/session", { method: "GET" });
}

export function loginWithPasscode(passcode: string): Promise<ApiResult<{ authenticated: boolean }>> {
  return requestJson<{ authenticated: boolean }>("/api/auth/login", {
    method: "POST",
    body: JSON.stringify({ passcode }),
  });
}

export function logoutSession(): Promise<ApiResult<{ authenticated: boolean }>> {
  return requestJson<{ authenticated: boolean }>("/api/auth/logout", {
    method: "POST",
    body: JSON.stringify({}),
  });
}

export interface TranscribeResponse {
  transcript: string;
  isEmpty: boolean;
  model: string;
}

export type RegisterKey = "everyday" | "polished" | "literary";
export type MeaningShift = "preserves" | "softens" | "strengthens";
export type TurnKind = "initial" | "retry" | "followup";

export interface CoachSituationPayload {
  id: string;
  category: string;
  categoryLabel: string;
  title: string;
  who: string;
  tone: string;
  goal: string;
  brief: string;
  openingLine: string;
}

export interface CoachRequestPayload {
  situation: CoachSituationPayload;
  userTranscript: string;
  calibration?: {
    comfortLevel: "finding-footing" | "comfortable-everyday" | "confident-seeking-nuance";
    curiosityNote: string;
  } | null;
  turnKind?: TurnKind;
  previousAttempt?: {
    transcript: string;
    polishedExpression: string;
    skillFocus?: string;
  };
}

export interface CoachFeedback {
  alreadyWorksWell: boolean;
  encouragement: string;
  registers: {
    everyday: {
      phrase: string;
      note: string;
    };
    polished: {
      phrase: string;
      note: string;
      meaningShift: MeaningShift;
      meaningShiftNote: string;
    };
    literary: {
      phrase: string;
      socialContext: string;
      caution: string;
    };
  };
  improvements: Array<{
    title: string;
    explanation: string;
    examplePhrase: string;
  }>;
  skillFocus: string;
  suggestedPhrases: Array<{
    expression: string;
    register: RegisterKey;
    note: string;
    socialContextNote?: string;
  }>;
  model: string;
  disclaimer: string;
}

export interface FollowupRequestPayload {
  previousSituation: {
    id: string;
    title: string;
    categoryLabel: string;
    goal: string;
  };
  skillFocus: string;
  learnedExpression: string;
  calibration?: {
    comfortLevel: "finding-footing" | "comfortable-everyday" | "confident-seeking-nuance";
    curiosityNote: string;
  } | null;
}

export interface FollowupSituation {
  id: string;
  category: string;
  categoryLabel: string;
  title: string;
  who: string;
  tone: string;
  goal: string;
  brief: string;
  partnerLabel: string;
  openingLine: string;
  transferHint: string;
  model: string;
}

export interface ReferenceAudioResult {
  blob: Blob;
  provider: "azure" | "kokoro";
  voice: string;
}

export function requestCoaching(
  payload: CoachRequestPayload
): Promise<ApiResult<CoachFeedback>> {
  return requestJson<CoachFeedback>("/api/coach", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function requestFollowup(
  payload: FollowupRequestPayload
): Promise<ApiResult<FollowupSituation>> {
  return requestJson<FollowupSituation>("/api/followup", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export async function requestReferenceAudio(payload: {
  text: string;
  voice?: string;
  register?: RegisterKey;
}): Promise<ApiResult<ReferenceAudioResult>> {
  try {
    const response = await fetch("/api/reference-audio", {
      method: "POST",
      credentials: "same-origin",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify(payload),
    });

    if (!response.ok) {
      const text = await response.text();
      let parsed: Record<string, unknown> = {};
      if (text) {
        try {
          parsed = JSON.parse(text) as Record<string, unknown>;
        } catch {
          parsed = {};
        }
      }
      const errorMessage =
        typeof parsed.error === "string"
          ? parsed.error
          : `Reference audio failed (HTTP ${response.status}).`;
      return { ok: false, status: response.status, error: errorMessage };
    }

    const blob = await response.blob();
    const providerHeader = response.headers.get("X-Saywell-TTS-Provider");
    const voiceHeader = response.headers.get("X-Saywell-TTS-Voice") ?? "";
    return {
      ok: true,
      status: response.status,
      data: {
        blob,
        provider: providerHeader === "kokoro" ? "kokoro" : "azure",
        voice: voiceHeader,
      },
    };
  } catch {
    return {
      ok: false,
      status: 0,
      error:
        "Could not reach Saywell for reference audio. Check your connection and try again.",
    };
  }
}

export async function transcribeAudio(blob: Blob): Promise<ApiResult<TranscribeResponse>> {
  const mimeType = blob.type || "audio/webm";
  try {
    const response = await fetch("/api/transcribe", {
      method: "POST",
      credentials: "same-origin",
      headers: {
        "Content-Type": mimeType,
      },
      body: blob,
    });
    const text = await response.text();
    let parsed: Record<string, unknown> = {};
    if (text) {
      try {
        parsed = JSON.parse(text) as Record<string, unknown>;
      } catch {
        parsed = {};
      }
    }
    if (!response.ok) {
      const errorMessage =
        typeof parsed.error === "string"
          ? parsed.error
          : `Transcription failed (HTTP ${response.status}).`;
      return { ok: false, status: response.status, error: errorMessage };
    }
    return {
      ok: true,
      status: response.status,
      data: parsed as unknown as TranscribeResponse,
    };
  } catch {
    return {
      ok: false,
      status: 0,
      error:
        "Could not reach Saywell for transcription. Your recording is preserved—check your connection and retry, or type your response below.",
    };
  }
}
