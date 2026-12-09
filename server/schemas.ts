import { z } from "zod";

export const registerKeySchema = z.enum(["everyday", "polished", "literary"]);
export const meaningShiftSchema = z.enum(["preserves", "softens", "strengthens"]);
export const turnKindSchema = z.enum(["initial", "retry", "followup"]);

export const situationContextSchema = z.object({
  id: z.string().min(1).max(80),
  category: z.string().min(1).max(60),
  categoryLabel: z.string().min(1).max(80),
  title: z.string().min(1).max(160),
  who: z.string().min(1).max(160),
  tone: z.string().min(1).max(160),
  goal: z.string().min(1).max(200),
  brief: z.string().min(1).max(800),
  openingLine: z.string().min(1).max(500),
});

export const calibrationContextSchema = z
  .object({
    comfortLevel: z.enum([
      "finding-footing",
      "comfortable-everyday",
      "confident-seeking-nuance",
    ]),
    curiosityNote: z.string().max(280),
  })
  .nullable()
  .optional();

export const coachRequestSchema = z.object({
  situation: situationContextSchema,
  userTranscript: z
    .string()
    .trim()
    .min(1, "Please provide your spoken or typed response before requesting coaching.")
    .max(1500, "Transcript exceeds the 1,500-character limit."),
  calibration: calibrationContextSchema,
  turnKind: turnKindSchema.default("initial"),
  previousAttempt: z
    .object({
      transcript: z.string().max(1500),
      polishedExpression: z.string().max(500),
      skillFocus: z.string().max(200).optional(),
    })
    .optional(),
});

export const coachingModelOutputSchema = z.object({
  alreadyWorksWell: z.boolean(),
  encouragement: z.string().min(1).max(500),
  registers: z.object({
    everyday: z.object({
      phrase: z.string().min(1).max(500),
      note: z.string().min(1).max(320),
    }),
    polished: z.object({
      phrase: z.string().min(1).max(500),
      note: z.string().min(1).max(320),
      meaningShift: meaningShiftSchema,
      meaningShiftNote: z.string().min(1).max(280),
    }),
    literary: z.object({
      phrase: z.string().min(1).max(500),
      socialContext: z.string().min(1).max(320),
      caution: z.string().min(1).max(320),
    }),
  }),
  improvements: z
    .array(
      z.object({
        title: z.string().min(1).max(120),
        explanation: z.string().min(1).max(320),
        examplePhrase: z.string().min(1).max(240),
      })
    )
    .min(1)
    .max(2),
  skillFocus: z.string().min(1).max(140),
  suggestedPhrases: z
    .array(
      z.object({
        expression: z.string().min(1).max(240),
        register: registerKeySchema,
        note: z.string().min(1).max(240),
        socialContextNote: z.string().max(240).optional(),
      })
    )
    .min(1)
    .max(3),
});

export type CoachRequest = z.infer<typeof coachRequestSchema>;
export type CoachingModelOutput = z.infer<typeof coachingModelOutputSchema>;

export interface CoachResponsePayload extends CoachingModelOutput {
  model: string;
  disclaimer: string;
}

export const LANGUAGE_ONLY_DISCLAIMER =
  "Language and phrasing feedback only — based on your transcript, not an assessment of pronunciation or accent.";

export const followupRequestSchema = z.object({
  previousSituation: z.object({
    id: z.string().min(1).max(80),
    title: z.string().min(1).max(160),
    categoryLabel: z.string().min(1).max(80),
    goal: z.string().min(1).max(200),
  }),
  skillFocus: z.string().trim().min(1).max(160),
  learnedExpression: z.string().trim().min(1).max(500),
  calibration: calibrationContextSchema,
});

export const followupModelOutputSchema = z.object({
  title: z.string().min(1).max(140),
  who: z.string().min(1).max(140),
  tone: z.string().min(1).max(140),
  goal: z.string().min(1).max(180),
  brief: z.string().min(1).max(500),
  partnerLabel: z.string().min(1).max(120),
  openingLine: z.string().min(1).max(400),
  transferHint: z.string().min(1).max(260),
});

export type FollowupRequest = z.infer<typeof followupRequestSchema>;
export type FollowupModelOutput = z.infer<typeof followupModelOutputSchema>;

export interface FollowupSituationPayload extends FollowupModelOutput {
  id: string;
  category: string;
  categoryLabel: string;
  model: string;
}

export const AZURE_EN_GB_VOICES = [
  "en-GB-SoniaNeural",
  "en-GB-RyanNeural",
  "en-GB-LibbyNeural",
  "en-GB-MaisieNeural",
  "en-GB-ThomasNeural",
] as const;

export const KOKORO_EN_GB_VOICES = [
  "bf_emma",
  "bf_alice",
  "bf_isabella",
  "bf_lily",
  "bm_daniel",
  "bm_fable",
  "bm_george",
  "bm_lewis",
] as const;

export const referenceAudioRequestSchema = z.object({
  text: z
    .string()
    .trim()
    .min(1, "Please provide a short phrase to synthesise.")
    .max(600, "Reference audio text is limited to 600 characters."),
  voice: z.string().trim().max(64).optional(),
  register: registerKeySchema.optional(),
});

export type ReferenceAudioRequest = z.infer<typeof referenceAudioRequestSchema>;
