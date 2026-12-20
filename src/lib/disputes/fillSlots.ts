/** Slots the app can fill from the dispute, the case and the building. */
export const KNOWN_SLOTS = [
  'first_name', 'unit', 'item', 'amount', 'rule', 'issue', 'date', 'time', 'months', 'days', 'count', 'unit_count',
  'location', 'neutral_lead', 'pet_name', 'amenity', 'status', 'condition', 'option', 'request', 'concern',
  'term_1', 'term_2', 'their_commitment', 'board_commitment', 'next_step',
] as const;
export type KnownSlot = (typeof KNOWN_SLOTS)[number];

/**
 * Slots only the person in the conversation can fill, because they are things
 * that were just said. The app never has a value for these: they always show
 * as a prompt telling the speaker what to put there.
 */
export const SPOKEN_SLOT_PROMPTS: Record<string, string> = {
  mirror_last_words: 'their last few words',
  their_point: 'their point, in their words',
  their_side_summary: 'your summary of their side',
  point_1: 'their first point',
  point_2: 'their second point',
  point_3: 'their third point',
  room_concern: 'what the room is worried about',
};

/** What to show when a known slot has no value yet. Anything not listed reads as its name with spaces. */
const KNOWN_SLOT_PROMPTS: Partial<Record<KnownSlot, string>> = {
  first_name: 'their first name',
  unit: 'their unit',
  unit_count: 'number of units',
  neutral_lead: 'the board member leading this',
  pet_name: "the pet's name",
  term_1: 'the first term',
  term_2: 'the second term',
  their_commitment: 'what they will do',
  board_commitment: 'what the board will do',
  next_step: 'the next step',
};

/** A value the object itself holds; never one inherited from Object, so a slot named {constructor} is just an unknown slot. */
function own<T>(obj: Record<string, T | undefined>, key: string): T | undefined {
  return Object.prototype.hasOwnProperty.call(obj, key) ? obj[key] : undefined;
}

/** The bracketed prompt shown in place of a slot with no value, for example "[their last few words]". */
export function slotPrompt(slot: string): string {
  const text = own(SPOKEN_SLOT_PROMPTS, slot)
    ?? own(KNOWN_SLOT_PROMPTS, slot)
    ?? slot.replace(/_/g, ' ').trim();
  return `[${text}]`;
}

export type SlotValues = Partial<Record<string, string | number | null | undefined>>;

/**
 * Replaces {slot} tokens in a play. A slot never renders as nothing: one with
 * no value, one the app cannot know, and one nobody has heard of all show as a
 * bracketed prompt, so the person reading it aloud sees there is a gap to fill.
 */
export function fillSlots(text: string, values: SlotValues = {}): string {
  return text.replace(/\{\s*([A-Za-z0-9_]+)\s*\}/g, (_token, slot: string) => {
    if (own(SPOKEN_SLOT_PROMPTS, slot) !== undefined) return slotPrompt(slot);
    const v = own(values, slot);
    const filled = v === null || v === undefined ? '' : String(v).trim();
    return filled || slotPrompt(slot);
  });
}
