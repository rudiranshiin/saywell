export type SituationCategory =
  | "politely-disagreeing"
  | "meeting-someone"
  | "making-a-request"
  | "telling-a-story"
  | "expressing-appreciation";

export interface Situation {
  id: string;
  category: SituationCategory;
  categoryLabel: string;
  title: string;
  who: string;
  tone: string;
  goal: string;
  brief: string;
  partnerLabel: string;
  openingLine: string;
}

export const EVERYDAY_SITUATIONS: readonly Situation[] = [
  {
    id: "friday-addon",
    category: "politely-disagreeing",
    categoryLabel: "Politely disagreeing",
    title: "Turning down a Friday add-on",
    who: "A teammate you respect",
    tone: "Warm, firm, unhurried",
    goal: "Say no without sounding brusque",
    brief:
      "It’s 4:30 pm on Friday. A colleague asks if you can review a long deck before Monday morning. You already have a full evening and want to decline cleanly while offering a Monday slot.",
    partnerLabel: "Your colleague says:",
    openingLine:
      "Any chance you could give this client deck a thorough read over the weekend? I’d love your eye on it before Monday’s call.",
  },
  {
    id: "new-table",
    category: "meeting-someone",
    categoryLabel: "Meeting someone",
    title: "Joining an unfamiliar table",
    who: "Two friendly strangers at a small dinner",
    tone: "Curious, relaxed, inviting",
    goal: "Open naturally beyond small talk",
    brief:
      "You’ve just arrived at a friend’s birthday dinner and sit opposite two guests you haven’t met yet. One of them smiles and asks how you know the host.",
    partnerLabel: "The guest across from you says:",
    openingLine:
      "Hello—I’m Hannah. Have you known Sam for ages, or did you get roped into tonight more recently?",
  },
  {
    id: "driveway-van",
    category: "making-a-request",
    categoryLabel: "Making a request",
    title: "Asking a neighbour to move a van",
    who: "A neighbour unloading groceries",
    tone: "Neighbourly, clear, light",
    goal: "Ask for space without sounding testy",
    brief:
      "You need to drive to an appointment in ten minutes, and a delivery van parked for your neighbour is blocking half your driveway. You catch your neighbour on the front path.",
    partnerLabel: "Your neighbour looks up and says:",
    openingLine:
      "Oh, morning! Sorry about the chaos out here—we’re just hauling the last couple of boxes inside.",
  },
  {
    id: "rainy-train",
    category: "telling-a-story",
    categoryLabel: "Telling a story",
    title: "Recounting a chaotic train journey",
    who: "A close friend over coffee",
    tone: "Playful, vivid, dryly amused",
    goal: "Share an anecdote with rhythm and wit",
    brief:
      "Your morning train stopped in a field for twenty minutes, the announcement cut out mid-sentence, and a stranger ended up sharing thermos tea with half the carriage. Your friend asks how you got here.",
    partnerLabel: "Your friend sets down two mugs and says:",
    openingLine:
      "You look like you’ve survived an expedition—what on earth happened on the line this morning?",
  },
  {
    id: "quiet-rescue",
    category: "expressing-appreciation",
    categoryLabel: "Expressing appreciation",
    title: "Thanking someone who stepped in quietly",
    who: "A senior colleague after a tricky meeting",
    tone: "Genuine, specific, composed",
    goal: "Express real gratitude without gushing",
    brief:
      "Midway through a tense client call, your numbers slide failed to load and a colleague smoothly covered the context until you recovered. You catch them in the kitchen afterwards.",
    partnerLabel: "Your colleague smiles and says:",
    openingLine:
      "Honestly, don’t mention it—screen-sharing always waits for the worst possible moment to misbehave.",
  },
];
