/**
 * Dispute defaults (pure): the words and dates the flag form and the dispute
 * view start from. Nothing here reads a store or calls a service.
 */
import type { CaseComm, CaseTrackerCase } from '@/types/issues';
import type { UnitInvoice } from '@/types/financial';
import type { Dispute, DisputeEvent, DisputeOrigin, DisputeParty, DisputeSide, DisputeStep, Temperature } from '@/types/disputes';
import { openingStep } from '@/lib/disputes/gates';
import { addDays } from '../../runbook/model';

/** The hold a dispute places on its action. Closing the dispute lifts only this hold. */
export const HOLD_REASON = (id: string) => `Dispute open · ${id}`;

export const DEFAULT_GROUND_RULES = [
  'One person talks at a time',
  'We talk about the issue, not each other',
  'Either side can call a pause, no reason needed',
  'Nothing is agreed until it is written and both confirm',
];

export const TEMPERATURE_LABEL: Record<Temperature, string> = { calm: 'Calm', tense: 'Tense', heated: 'Heated', hostile: 'Hostile' };
export const TEMPERATURE_HELP: Record<Temperature, string> = {
  calm: 'A disagreement, said politely. Straight to hearing both sides.',
  tense: 'Short answers, clipped tone. Straight to hearing both sides.',
  heated: 'Raised voices or sharp emails. Starts with a cooling-off note.',
  hostile: 'Raised voices, threats to sue or stop paying, or someone hung up. Starts with a cooling-off day before anyone talks again.',
};

/** The five steps a person sees. `closed` is a status, not a row. */
export const TRACK_STEPS: Exclude<DisputeStep, 'closed'>[] = ['cool_down', 'hear', 'confirm', 'trade', 'agreement'];
export const STEP_NAME: Record<DisputeStep, string> = {
  cool_down: 'Cool it down', hear: 'Hear both sides', confirm: 'Confirm what we heard', trade: 'Trade on terms',
  agreement: 'Agreement and follow-through', closed: 'Closed',
};
/** 1 to 5; a closed dispute reads as its last step. */
export function stepNumber(step: DisputeStep): number {
  const i = TRACK_STEPS.indexOf(step as Exclude<DisputeStep, 'closed'>);
  return i === -1 ? TRACK_STEPS.length : i + 1;
}

export type FlagOrigin = Extract<DisputeOrigin, 'meeting' | 'call' | 'one_on_one' | 'email' | 'hallway'>;
export const ORIGINS: { id: FlagOrigin; label: string }[] = [
  { id: 'meeting', label: 'In a meeting' }, { id: 'call', label: 'On a call' }, { id: 'one_on_one', label: 'One on one' },
  { id: 'email', label: 'Email or letter' }, { id: 'hallway', label: 'Hallway' },
];
export const ORIGIN_PHRASE: Record<DisputeOrigin, string> = {
  meeting: 'in a meeting', call: 'on a call', one_on_one: 'in a one on one', email: 'by email', hallway: 'in the hallway',
  case_step: 'on a step of the action', other: 'in conversation',
};

export const firstName = (name?: string | null) => (name ?? '').trim().split(/\s+/)[0] || 'the owner';
const day = (iso: string) => iso.slice(0, 10);

/** A logged call or email; anything else (a posted notice, a status note) is neither. */
export function commKind(m: Pick<CaseComm, 'method'>): 'call' | 'email' | null {
  const method = (m.method || '').toLowerCase();
  if (method === 'phone' || method === 'call') return 'call';
  if (method === 'email') return 'email';
  return null;
}

/** The newest entry on the action's communications; entries are appended, so ties go to the later one. */
export function newestComm(c: Pick<CaseTrackerCase, 'comms'>): CaseComm | undefined {
  return (c.comms ?? []).reduce<CaseComm | undefined>((best, m) => (!best || (m.date || '') >= (best.date || '') ? m : best), undefined);
}

export interface OriginGuess { origin: 'call' | 'email'; commId: string; date: string }

/** Where the dispute likely started: the newest communication, when it was a call or an email. */
export function originGuess(c: Pick<CaseTrackerCase, 'comms'>): OriginGuess | null {
  const m = newestComm(c);
  const kind = m ? commKind(m) : null;
  return m && kind ? { origin: kind, commId: m.id, date: day(m.date || '') } : null;
}

/** The same guess, only when that call or email was logged today or yesterday. */
export function recentHardTalk(c: Pick<CaseTrackerCase, 'comms'>, today: string): OriginGuess | null {
  const g = originGuess(c);
  return g && g.date && g.date >= addDays(today, -1) && g.date <= today ? g : null;
}

/** What is in dispute, in a few words: the linked charge, else the action's title. */
export function disputedWhat(c: Pick<CaseTrackerCase, 'title' | 'linkedInvoiceIds'>, invoices: Pick<UnitInvoice, 'id' | 'description'>[] = []): string {
  const inv = invoices.find(i => (c.linkedInvoiceIds ?? []).includes(i.id) && i.description);
  return inv ? inv.description.toLowerCase() : c.title;
}

export function defaultTitle(c: Pick<CaseTrackerCase, 'title' | 'linkedInvoiceIds' | 'unit'>, invoices: Pick<UnitInvoice, 'id' | 'description'>[] = [], unit: string = c.unit): string {
  return `Unit ${unit} disputes ${disputedWhat(c, invoices)}`;
}

/**
 * How the viewer is already part of the action. Invoices do not record who
 * posted them, so "You posted the charge" cannot be said and is left out.
 */
export function actorNote(c: Pick<CaseTrackerCase, 'assignedTo' | 'assignedRole'>, viewer: { name: string; role: string }): string {
  const assigned = (!!c.assignedTo && c.assignedTo === viewer.name) || (!c.assignedTo && !!c.assignedRole && c.assignedRole === viewer.role);
  return assigned ? 'You are assigned this action' : '';
}

const MONEY = new Set(['delinquent_accounts', 'special_assessment', 'fine_hearing']);
const RULES = new Set(['covenant_violations', 'pet_animal', 'architectural_review', 'governing_docs', 'amenities', 'move_in_out', 'security']);
const BUILDING = new Set(['damage_responsibility', 'common_area_repairs', 'insurance_claims', 'vendor_issue']);

export interface TermSuggestion { kind: 'fixed' | 'flexible'; body: string }

/** Starting terms: what the board cannot trade, and where there is room. Shown unsaved until kept. */
export function termSuggestions(disputeType: string, c: Pick<CaseTrackerCase, 'unit'> | undefined, unitCount: number): TermSuggestion[] {
  const all = unitCount > 1 ? `all ${unitCount} units` : 'every unit';
  if (MONEY.has(disputeType)) return [
    { kind: 'fixed', body: `The amount charged is the same for ${all}` },
    { kind: 'fixed', body: 'The due date and late fee come from the bylaws' },
    { kind: 'flexible', body: 'When and how it is paid' },
    { kind: 'flexible', body: 'A written payment plan, on the terms every owner gets' },
    { kind: 'flexible', body: 'How the board gives notice next time' },
  ];
  if (RULES.has(disputeType)) return [
    { kind: 'fixed', body: `The rule applies to ${all}` },
    { kind: 'fixed', body: 'A change to the rule needs a vote, not a conversation' },
    { kind: 'flexible', body: 'How long there is to come into line' },
    { kind: 'flexible', body: 'How the board checks back, and when' },
  ];
  if (BUILDING.has(disputeType)) return [
    { kind: 'fixed', body: 'Who pays follows the governing documents and the insurance policy' },
    { kind: 'fixed', body: 'Work on common elements goes through the board' },
    { kind: 'flexible', body: 'When the work is scheduled' },
    { kind: 'flexible', body: `How Unit ${c?.unit || 'the unit'} is kept informed` },
  ];
  return [
    { kind: 'fixed', body: `Every owner is treated the same across ${all}` },
    { kind: 'fixed', body: 'The governing documents decide what the board can do' },
    { kind: 'flexible', body: 'Timing' },
    { kind: 'flexible', body: 'How and when the board follows up' },
  ];
}

/** What usually sits under a position, to tap instead of type. */
export function interestSuggestions(disputeType: string, side: DisputeSide): string[] {
  if (side === 'board') {
    const base = ['Treating every unit the same', 'Following the governing documents', 'Not setting a precedent'];
    return MONEY.has(disputeType) ? [...base, 'Keeping the budget whole'] : BUILDING.has(disputeType) ? [...base, 'Protecting the building'] : [...base, 'Keeping the peace in the building'];
  }
  const base = ['Being heard before anything is decided', 'Being treated the same as everyone else'];
  if (MONEY.has(disputeType)) return [...base, 'Time to pay', 'Knowing what the charge is for'];
  if (RULES.has(disputeType)) return [...base, 'Enjoying their home', 'Clear notice of what the rule is'];
  if (BUILDING.has(disputeType)) return [...base, 'Getting the problem fixed', 'Not paying for something that is not theirs'];
  return [...base, 'Respect', 'A clear answer'];
}

export interface UnknownSuggestion { question: string; askWhom: string }

/** Questions worth answering before anyone proposes anything. */
export function unknownSuggestions(disputeType: string): UnknownSuggestion[] {
  if (MONEY.has(disputeType)) return [
    { question: 'Did the notice reach them, and when?', askWhom: 'Owner' },
    { question: 'Was a payment sent that has not posted?', askWhom: 'Treasurer' },
    { question: 'What do the bylaws say about the late fee and the grace period?', askWhom: 'Secretary' },
  ];
  if (RULES.has(disputeType)) return [
    { question: 'Which rule, and where is it written?', askWhom: 'Secretary' },
    { question: 'Has the rule been applied the same way to other units?', askWhom: 'Board' },
    { question: 'Did they know about the rule before this?', askWhom: 'Owner' },
  ];
  if (BUILDING.has(disputeType)) return [
    { question: 'Where did the problem start: a unit or a common element?', askWhom: 'Manager or vendor' },
    { question: 'What do the governing documents say about who maintains it?', askWhom: 'Secretary' },
    { question: 'Is any of it covered by insurance?', askWhom: 'Treasurer' },
  ];
  return [
    { question: 'What exactly was said, and by whom?', askWhom: 'Owner' },
    { question: 'What do the governing documents say?', askWhom: 'Secretary' },
  ];
}

/** The one sentence an owner would be shown. Never the temperature or a note. */
export function ownerStatusLine(dispute: Pick<Dispute, 'feesPaused'>, what: string, lateFeesOn = true): string {
  return `The board is reviewing your concern about ${what}.${dispute.feesPaused && lateFeesOn ? ' Late fees on it are paused while this is open.' : ''}`;
}

/** The step a dispute opened at. */
export function openedAtStep(dispute: Pick<Dispute, 'id' | 'temperature' | 'step'>, events: Pick<DisputeEvent, 'disputeId' | 'kind' | 'tempAfter' | 'body'>[]): DisputeStep {
  const flagged = events.find(e => e.disputeId === dispute.id && e.kind === 'flagged' && e.tempAfter);
  if (flagged?.tempAfter) return openingStep(flagged.tempAfter);
  if (dispute.step === 'cool_down' || events.some(e => e.disputeId === dispute.id && e.kind === 'step' && e.body.startsWith('cool_down'))) return 'cool_down';
  return 'hear';
}

/** The step a `step` event moved to (its body reads "hear → confirm"). */
export function stepEventTarget(e: Pick<DisputeEvent, 'body'>): DisputeStep | null {
  const to = e.body.split('→').pop()?.trim() as DisputeStep | undefined;
  return to && to in STEP_NAME ? to : null;
}

/**
 * When the current step is due: a day to cool down, three days from opening
 * to hear both sides, two days after the second side was written down to
 * confirm. Later steps carry no date yet.
 */
export function stepDue(dispute: Pick<Dispute, 'id' | 'step' | 'openedAt'>, events: Pick<DisputeEvent, 'disputeId' | 'kind' | 'body' | 'createdAt'>[] = []): string | null {
  const opened = day(dispute.openedAt);
  if (dispute.step === 'cool_down') return addDays(opened, 1);
  if (dispute.step === 'hear') return addDays(opened, 3);
  if (dispute.step === 'confirm') {
    const mine = events.filter(e => e.disputeId === dispute.id);
    // Only the two write-downs count; a coached talk later on does not restart the clock.
    const heard = mine.filter(e => e.kind === 'talk' && e.body.startsWith('Heard ')).map(e => e.createdAt).sort().pop()
      ?? mine.filter(e => e.kind === 'step' && stepEventTarget(e) === 'confirm').map(e => e.createdAt).sort().pop();
    return addDays(day(heard ?? dispute.openedAt), 2);
  }
  return null;
}

export const isHeard = (p?: Pick<DisputeParty, 'positionText'>) => !!p?.positionText.trim();

export type NextKind =
  | 'send_note' | 'hear_owner' | 'hear_board' | 'write_summary' | 'fix_summary' | 'await_confirm' | 'build' | 'review_agreement'
  | 'await_signatures' | 'later' | 'closed';
export interface NextMove { kind: NextKind; sentence: string; short: string }

type NextParty = Pick<DisputeParty, 'disputeId' | 'side' | 'displayName' | 'positionText'> & Partial<Pick<DisputeParty, 'summarySentAt' | 'confirmedAt' | 'correctionText'>>;

/** What the lead does next, as the Next card says it and as a row shortens it. */
export function nextMove(dispute: Pick<Dispute, 'id' | 'step' | 'status'>, parties: NextParty[], o: { agreementOut?: boolean } = {}): NextMove {
  const mine = parties.filter(p => p.disputeId === dispute.id);
  const owner = mine.find(p => p.side === 'owner');
  const board = mine.find(p => p.side === 'board');
  const first = firstName(owner?.displayName);
  if (dispute.status !== 'open') return { kind: 'closed', sentence: 'This dispute is closed.', short: 'Closed' };
  if (dispute.step === 'cool_down') return { kind: 'send_note', sentence: `Send ${first} the cooling-off note.`, short: 'Send the cooling-off note' };
  if (dispute.step === 'hear' && !isHeard(owner)) return { kind: 'hear_owner', sentence: `Hear ${first}'s side.`, short: `Hear ${first}'s side` };
  if (dispute.step === 'hear' && !isHeard(board)) return { kind: 'hear_board', sentence: "Write down the board's side.", short: "Write down the board's side" };
  if (dispute.step === 'hear' || dispute.step === 'confirm') {
    if (owner?.confirmedAt) return { kind: 'build', sentence: 'Build the agreement from what can move.', short: 'Build the agreement' };
    if (owner?.summarySentAt) return { kind: 'await_confirm', sentence: `Waiting for ${first} to say if the summary is right.`, short: `Waiting on ${first} to confirm` };
    if (owner?.correctionText) return { kind: 'fix_summary', sentence: 'Fix the summary and resend.', short: 'Fix the summary and resend' };
    return { kind: 'write_summary', sentence: `Send ${first} what you heard, to confirm.`, short: `Confirm what you heard with ${first}` };
  }
  if (dispute.step === 'trade') return { kind: 'build', sentence: 'Build the agreement from what can move.', short: 'Build the agreement' };
  if (dispute.step === 'agreement') {
    return o.agreementOut
      ? { kind: 'await_signatures', sentence: 'The agreement is out for signatures.', short: 'Waiting on signatures' }
      : { kind: 'review_agreement', sentence: `Review the agreement and send it to ${first} to sign.`, short: 'Send the agreement to sign' };
  }
  return { kind: 'later', sentence: STEP_NAME[dispute.step], short: STEP_NAME[dispute.step] };
}

/** What is in dispute, taken from the dispute's title ("Unit 4B disputes the late fee"). */
export const whatOf = (title: string) => title.replace(/^.*?\sdisputes\s+/, '') || title;

/** The cooling-off note, as an Outbox draft. Never sent from here. */
export function coolingNote(o: { ownerName: string; what: string; leadName: string; feesPaused: boolean }): { subject: string; body: string } {
  return {
    subject: `About our conversation on ${o.what}`,
    body: `Hello ${firstName(o.ownerName)}, I am sorry our last conversation about ${o.what} ended the way it did. Nothing is due from you on it this week${o.feesPaused ? ', and late fees on it are paused while we sort this out' : ''}. ${firstName(o.leadName)}, who was not part of the original decision, will be in touch to hear your side. You do not need to do anything until then.`,
  };
}
