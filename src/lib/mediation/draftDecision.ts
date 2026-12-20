// The first draft of a decision, built from the gaps and nothing else. No AI.
// Every stub carries a [bracketed prompt] for the mediator to replace, and a
// decision cannot be released while one is left.

import type { DecisionLine, GapRow, MediationParty } from '@/types/mediation';

export type LineStub = Pick<DecisionLine, 'body' | 'asksPartyId' | 'basis' | 'issueId' | 'sortOrder'>;

export interface DraftDecision {
  lines: LineStub[];
  commonGround: string[];
}

const ORDINALS = ['first', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh', 'eighth', 'ninth', 'tenth'];

export function ordinal(n: number): string {
  return ORDINALS[n - 1] ?? `${n}th`;
}

/** How a party is named in a line: their unit when they have one, else their name. */
export function partyLabel(p: MediationParty): string {
  return p.unitNumber?.trim() || p.displayName;
}

/** A [bracketed prompt] the mediator has not replaced yet. */
const PROMPT = /\[[^\]]*\]/;

export function hasOpenPrompt(text: string): boolean {
  return PROMPT.test(text);
}

/**
 * Line stubs for the mediator to finish:
 *
 *   easy trade     asks the giver; "{issue}: {giver} agrees to [write the specific change]"
 *   needs a call   asks both; "{issue}: [your call]"
 *   low for both   last; leave it out or write a small step
 *
 * Issues the two ranked close together get no line. `basis` is the mediator's
 * own note of where a line came from and is never shown to either party.
 */
export function draftDecision(gaps: GapRow[], parties: { a: MediationParty; b: MediationParty }): DraftDecision {
  const name = { a: partyLabel(parties.a), b: partyLabel(parties.b) };
  const lines: LineStub[] = [];
  const add = (stub: Omit<LineStub, 'sortOrder'>) => lines.push({ ...stub, sortOrder: lines.length + 1 });

  for (const g of gaps) {
    if (g.kind !== 'easy_trade' || !g.giver) continue;
    const giver = g.giver;
    const other = giver === 'a' ? 'b' : 'a';
    const rank = { a: g.rankA, b: g.rankB };
    add({
      body: `${g.label}: ${name[giver]} agrees to [write the specific change]`,
      asksPartyId: parties[giver].id,
      basis: `From ${name[other]}'s ${ordinal(rank[other])}, ${name[giver]}'s ${ordinal(rank[giver])}`,
      issueId: g.issueId,
    });
  }
  for (const g of gaps) {
    if (g.kind !== 'needs_call') continue;
    add({
      body: `${g.label}: [your call]`,
      asksPartyId: null,
      basis: `High for both: ${name.a}'s ${ordinal(g.rankA)}, ${name.b}'s ${ordinal(g.rankB)}`,
      issueId: g.issueId,
    });
  }
  for (const g of gaps) {
    if (g.kind !== 'low_for_both') continue;
    add({
      body: `${g.label}: [leave as it is, or write a small step]`,
      asksPartyId: null,
      basis: `Low for both: ${name.a}'s ${ordinal(g.rankA)}, ${name.b}'s ${ordinal(g.rankB)}`,
      issueId: g.issueId,
    });
  }

  return {
    lines,
    commonGround: [
      '[Something both of them want]',
      '[Something both of them said about living next to each other]',
      '[Something neither of them is asking for]',
    ],
  };
}

/**
 * Why a draft cannot be released yet, in the mediator's words. Empty when it
 * can. The database refuses the same things; this is so the screen can say so
 * before the mediator tries.
 */
export function releaseBlockers(
  decision: { reasonNote: string; commonGround: string[]; shareCommonGround: boolean },
  lines: Pick<DecisionLine, 'body'>[],
): string[] {
  const out: string[] = [];
  if (lines.length === 0) out.push('Add at least one line.');
  const unfinished = lines.filter(l => !l.body.trim() || hasOpenPrompt(l.body)).length;
  if (unfinished > 0) out.push(unfinished === 1 ? 'One line still has a [bracketed] prompt.' : `${unfinished} lines still have a [bracketed] prompt.`);
  if (hasOpenPrompt(decision.reasonNote)) out.push('The note to both owners still has a [bracketed] prompt.');
  if (decision.shareCommonGround && decision.commonGround.some(hasOpenPrompt)) {
    out.push('Common ground still has a [bracketed] prompt. Finish it, or turn off sharing it.');
  }
  return out;
}
