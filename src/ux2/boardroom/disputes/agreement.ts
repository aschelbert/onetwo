/**
 * The agreement (pure): the lines exactly as shown, and the hash a signature
 * is taken against.
 */
import type { AgreementLine, DisputeAgreement, DisputeSignature, DisputeTerm } from '@/types/disputes';
import { dayLabel } from '../../home/calendar';
import { firstName } from './defaults';

const MONTH_NAMES = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

/** "$370" or "$308.33": cents only when there are some. */
export function money(n: number): string {
  const cents = Math.round(n * 100);
  return '$' + (cents % 100 === 0 ? (cents / 100).toLocaleString('en-US') : (cents / 100).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }));
}

/** The same day k months on, held to the end of a shorter month. */
export function addMonths(iso: string, k: number): string {
  const [y, m, d] = iso.split('-').map(Number);
  const first = new Date(Date.UTC(y, m - 1 + k, 1));
  const last = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 0)).getUTCDate();
  return `${first.getUTCFullYear()}-${String(first.getUTCMonth() + 1).padStart(2, '0')}-${String(Math.min(d, last)).padStart(2, '0')}`;
}

/** Each payment: the total over the months, to the cent; the last one takes the remainder. */
export function planAmounts(total: number, months: number): number[] {
  const n = Math.max(1, Math.floor(months));
  const cents = Math.round(total * 100);
  const each = Math.round(cents / n);
  return Array.from({ length: n }, (_, i) => (i < n - 1 ? each : cents - each * (n - 1)) / 100);
}

export const planDates = (firstDue: string, months: number): string[] => Array.from({ length: Math.max(1, months) }, (_, i) => addMonths(firstDue, i));
const monthName = (iso: string) => MONTH_NAMES[Number(iso.split('-')[1]) - 1];

export function planSentence(unit: string, total: number, months: number, firstDue: string): string {
  const amount = planAmounts(total, months)[0];
  const dates = planDates(firstDue, months);
  const span = months > 1 ? `${monthName(dates[0])} through ${monthName(dates[dates.length - 1])}` : `in ${monthName(dates[0])}`;
  return `Unit ${unit} pays ${money(amount)} a month for ${months} month${months === 1 ? '' : 's'}, ${span}.`;
}

export const feeSentence = (amount: number) => `The ${money(amount)} late fee is removed.`;

type TermLike = Pick<DisputeTerm, 'kind' | 'body' | 'ownerSide' | 'ownerRole' | 'dueOn' | 'termType' | 'data' | 'sortOrder'>;

export function whoLabel(t: Pick<DisputeTerm, 'ownerSide' | 'ownerRole'>, owner: { displayName: string } | undefined): string {
  if (t.ownerSide === 'owner') return firstName(owner?.displayName);
  return t.ownerRole || (t.ownerSide === 'board' ? 'The board' : '');
}

export function whenLabel(t: Pick<DisputeTerm, 'dueOn' | 'termType' | 'data'>): string {
  if (t.termType === 'payment_plan' && t.data?.first_due) return `From ${dayLabel(t.data.first_due)}`;
  if (t.data?.when === 'meeting') return 'Next board meeting';
  if (t.data?.when === 'signing' || !t.dueOn) return 'On signing';
  return `By ${dayLabel(t.dueOn)}`;
}

const sortDay = (t: Pick<DisputeTerm, 'dueOn' | 'termType' | 'data'>) => (t.termType === 'payment_plan' ? t.data?.first_due : t.data?.when === 'signing' ? '' : t.data?.when === 'meeting' ? '9999' : t.dueOn) ?? '';

/** Held lines first, then the traded ones by date. */
export function buildBody(terms: TermLike[], owner: { displayName: string } | undefined): AgreementLine[] {
  const agreed = terms.filter(t => t.kind === 'agreed');
  const held = agreed.filter(t => t.termType === 'held').sort((a, b) => a.sortOrder - b.sortOrder);
  const traded = agreed.filter(t => t.termType !== 'held').sort((a, b) => sortDay(a).localeCompare(sortDay(b)) || a.sortOrder - b.sortOrder);
  return [
    ...held.map(t => ({ text: t.body, who: '', when: '', held: true })),
    ...traded.map(t => ({ text: t.body, who: whoLabel(t, owner), when: whenLabel(t), held: false })),
  ];
}

/** JSON with sorted keys and no whitespace, so the same lines always give the same text. */
export function canonical(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonical).join(',')}]`;
  if (value && typeof value === 'object') {
    const o = value as Record<string, unknown>;
    return `{${Object.keys(o).sort().map(k => `${JSON.stringify(k)}:${canonical(o[k])}`).join(',')}}`;
  }
  return JSON.stringify(value ?? null);
}

/** sha256, as hex, of the canonical JSON of the lines. */
export async function hashBody(body: AgreementLine[]): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(canonical(body)));
  return Array.from(new Uint8Array(digest)).map(b => b.toString(16).padStart(2, '0')).join('');
}

/** The agreement people are signing now: the newest one that is out, if any. */
export function currentAgreement(agreements: DisputeAgreement[], disputeId: string): DisputeAgreement | undefined {
  return agreements.filter(a => a.disputeId === disputeId && a.status === 'sent').sort((a, b) => b.version - a.version)[0];
}
/** The newest agreement everyone signed. */
export function signedAgreement(agreements: DisputeAgreement[], disputeId: string): DisputeAgreement | undefined {
  return agreements.filter(a => a.disputeId === disputeId && a.status === 'signed').sort((a, b) => b.version - a.version)[0];
}

export interface SignatureState { owner?: DisputeSignature; board: DisputeSignature[]; complete: boolean }

/** Who has signed these exact lines. A signature on other lines does not count. */
export function signatureState(a: Pick<DisputeAgreement, 'id' | 'bodyHash' | 'boardSignaturesRequired'>, signatures: DisputeSignature[]): SignatureState {
  const mine = signatures.filter(s => s.agreementId === a.id && s.bodyHash === a.bodyHash);
  const owner = mine.find(s => s.signerKind === 'owner');
  const seen = new Set<string>();
  const board = mine.filter(s => s.signerKind === 'board' && !!s.tenantUserId && !seen.has(s.tenantUserId) && !!seen.add(s.tenantUserId));
  return { owner, board, complete: !!owner && board.length >= a.boardSignaturesRequired };
}

/** Why a signature cannot be taken, or null when it can. */
export function signRefusal(a: Pick<DisputeAgreement, 'status' | 'bodyHash'> | undefined, hash: string, typedName: string): 'changed' | 'name' | null {
  if (!a || a.status !== 'sent' || a.bodyHash !== hash) return 'changed';
  return typedName.trim() ? null : 'name';
}

const esc = (s: string) => s.replace(/[&<>"]/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch] as string));

/** The signed agreement as a page that prints cleanly, for the unit's documents. */
export function agreementHtml(o: { title: string; unit: string; body: AgreementLine[]; signatures: { label: string; name: string; date: string; onPaper?: boolean }[]; signedOn: string; hash: string }): string {
  const rows = o.body.map(l => `<tr><td>${esc(l.text)}</td><td>${l.held ? 'Held, not traded' : esc(l.who)}</td><td>${esc(l.when)}</td></tr>`).join('');
  const sigs = o.signatures.map(s => `<li>${esc(s.label)}: ${esc(s.name)}, ${esc(s.date)}${s.onPaper ? ' (signed on paper)' : ''}</li>`).join('');
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>${esc(o.title)}</title><style>body{font:15px/1.5 Georgia,serif;max-width:720px;margin:40px auto;padding:0 20px;color:#111}table{border-collapse:collapse;width:100%}td,th{border-bottom:1px solid #ccc;padding:8px 6px;text-align:left;vertical-align:top}small{color:#555}</style></head><body><h1>${esc(o.title)}</h1><p>Unit ${esc(o.unit)}. Agreed ${esc(o.signedOn)}.</p><table><thead><tr><th>What we agreed</th><th>Who</th><th>When</th></tr></thead><tbody>${rows}</tbody></table><h2>Signed in the app</h2><ul>${sigs}</ul><p><small>Each signature is a typed name, recorded with the time, against these exact lines. Reference ${esc(o.hash.slice(0, 16))}.</small></p></body></html>`;
}
