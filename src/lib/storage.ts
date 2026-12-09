export const CONSENT_VERSION = "2026-12-05-v1";
const STORAGE_KEY = "saywell_local_state_v1";

export type RegisterKey = "everyday" | "polished" | "literary";
export type ComfortLevel = "finding-footing" | "comfortable-everyday" | "confident-seeking-nuance";

export interface CalibrationData {
  comfortLevel: ComfortLevel;
  curiosityNote: string;
  updatedAt: string;
}

export interface UserPreferences {
  consentAcceptedAt: string | null;
  consentVersion: string | null;
  localOnlyMode: boolean;
  calibration: CalibrationData | null;
}

export interface SavedPhrase {
  id: string;
  expression: string;
  register: RegisterKey;
  originalUserLine: string;
  situationLabel: string;
  coachingNote: string;
  socialContextNote?: string;
  savedAt: string;
  revisitCount: number;
  lastRevisitedAt?: string;
}

export interface ActivityEntry {
  id: string;
  completedAt: string;
  situationId: string;
  situationCategory: string;
  usedTypingFallback: boolean;
  didRetry: boolean;
  didFollowUp: boolean;
  savedPhraseCount: number;
}

export interface LocalAppState {
  preferences: UserPreferences;
  phrases: SavedPhrase[];
  activity: ActivityEntry[];
}

export function createDefaultLocalState(): LocalAppState {
  return {
    preferences: {
      consentAcceptedAt: null,
      consentVersion: null,
      localOnlyMode: false,
      calibration: null,
    },
    phrases: [],
    activity: [],
  };
}

export function hasValidConsent(preferences: UserPreferences): boolean {
  return Boolean(
    preferences.consentAcceptedAt && preferences.consentVersion === CONSENT_VERSION
  );
}

export function loadLocalState(): LocalAppState {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      return createDefaultLocalState();
    }
    const parsed = JSON.parse(raw) as Partial<LocalAppState>;
    const defaults = createDefaultLocalState();
    return {
      preferences: {
        consentAcceptedAt:
          typeof parsed.preferences?.consentAcceptedAt === "string"
            ? parsed.preferences.consentAcceptedAt
            : null,
        consentVersion:
          typeof parsed.preferences?.consentVersion === "string"
            ? parsed.preferences.consentVersion
            : null,
        localOnlyMode: Boolean(parsed.preferences?.localOnlyMode),
        calibration: parsed.preferences?.calibration ?? null,
      },
      phrases: Array.isArray(parsed.phrases) ? parsed.phrases : defaults.phrases,
      activity: Array.isArray(parsed.activity) ? parsed.activity : defaults.activity,
    };
  } catch {
    return createDefaultLocalState();
  }
}

export function saveLocalState(state: LocalAppState): void {
  window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
}

export function clearAllLocalData(): LocalAppState {
  window.localStorage.removeItem(STORAGE_KEY);
  return createDefaultLocalState();
}

export function serializeExportJson(state: LocalAppState): string {
  return JSON.stringify(
    {
      exportedAt: new Date().toISOString(),
      app: "Saywell",
      schemaVersion: 1,
      note: "Practice activity records session counts only; it is not a claim of measured speaking improvement.",
      ...state,
    },
    null,
    2
  );
}

export function pickRevisitCue(
  phrases: readonly SavedPhrase[],
  dismissedIds: ReadonlySet<string>
): SavedPhrase | null {
  const candidates = phrases.filter((item) => !dismissedIds.has(item.id));
  if (candidates.length === 0) {
    return null;
  }
  const sorted = [...candidates].sort((a, b) => {
    const aTime = a.lastRevisitedAt ? Date.parse(a.lastRevisitedAt) : 0;
    const bTime = b.lastRevisitedAt ? Date.parse(b.lastRevisitedAt) : 0;
    if (aTime !== bTime) {
      return aTime - bTime;
    }
    if (a.revisitCount !== b.revisitCount) {
      return a.revisitCount - b.revisitCount;
    }
    return Date.parse(a.savedAt) - Date.parse(b.savedAt);
  });
  return sorted[0] ?? null;
}
