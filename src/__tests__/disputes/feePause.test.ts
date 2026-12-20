import { beforeEach, describe, expect, it } from 'vitest';
import { isFeePaused } from '@/ux2/boardroom/disputes/feePause';
import { HOLD_REASON } from '@/ux2/boardroom/disputes/defaults';
import { runCollections } from '@/ux2/boardroom/collections';
import { useFinancialStore } from '@/store/useFinancialStore';
import { useIssuesStore } from '@/store/useIssuesStore';
import { useDisputesStore } from '@/store/useDisputesStore';
import { seedChartOfAccounts } from '@/data/financial';
import type { Unit } from '@/types/financial';
import type { CaseTrackerCase } from '@/types/issues';

const d = (over = {}) => ({ status: 'open' as const, feesPaused: true, unitNumber: '1A', caseId: 'c1', ...over });

describe('isFeePaused', () => {
  const cases = [{ id: 'c1', linkedInvoiceIds: ['inv1'] }, { id: 'c2', linkedInvoiceIds: [] }];
  it('pauses the invoice the action links, and no other', () => {
    expect(isFeePaused('1A', 'inv1', [d()], cases)).toBe(true);
    expect(isFeePaused('1A', 'inv2', [d()], cases)).toBe(false);
  });
  it('pauses every invoice on the unit when the action links none', () => {
    expect(isFeePaused('1A', 'anything', [d({ caseId: 'c2' })], cases)).toBe(true);
  });
  it('leaves other units, closed disputes and unpaused disputes alone', () => {
    expect(isFeePaused('1B', 'inv1', [d()], cases)).toBe(false);
    expect(isFeePaused('1A', 'inv1', [d({ status: 'resolved' as const })], cases)).toBe(false);
    expect(isFeePaused('1A', 'inv1', [d({ feesPaused: false })], cases)).toBe(false);
    expect(isFeePaused('1A', 'inv1', [], cases)).toBe(false);
  });
});

const unit = (number: string, monthlyFee: number): Unit => ({
  number, owner: `Owner ${number}`, email: '', phone: '', monthlyFee, votingPct: 25, status: 'ACTIVE', balance: 0, moveIn: null, sqft: 0, bedrooms: 0, parking: null,
  payments: [], lateFees: [], specialAssessments: [],
});
const fin = () => useFinancialStore.getState();
const feesFor = (invoiceId: string) => fin().unitInvoices.filter(i => i.type === 'fee' && i.forInvoiceId === invoiceId);

describe('late fees and collections while a dispute is open', () => {
  let nov = ''; let dec = ''; let caseId = '';
  beforeEach(async () => {
    localStorage.clear();
    useFinancialStore.setState({
      tenantId: null, chartOfAccounts: [...seedChartOfAccounts], acctStatus: Object.fromEntries(seedChartOfAccounts.map(a => [a.num, true])),
      generalLedger: [], glNextId: 1000, units: [unit('1A', 450), unit('1B', 475)], unitInvoices: [], hoaDueDay: 15, autoReserveTransfer: false,
      autoBillingEnabled: true, lastBillingRun: null, lateFeeEnabled: true, lateFeeAmount: 25, lateFeeGraceDays: 15, lastLateFeeRun: null, closedThrough: null, runbooksOff: [],
    });
    useDisputesStore.setState({ disputes: [], parties: [], terms: [], events: [], roster: [], saveError: null });
    useIssuesStore.setState({ cases: [] });
    fin().runMonthlyBilling('2026-11', '2026-11-01');
    fin().runMonthlyBilling('2026-12', '2026-12-01');
    const dues = fin().unitInvoices.filter(i => i.type === 'monthly' && i.unitNumber === '1A');
    nov = dues.find(i => i.dueDate.startsWith('2026-11'))!.id;
    dec = dues.find(i => i.dueDate.startsWith('2026-12'))!.id;
    caseId = useIssuesStore.getState().createCase({ catId: 'financial', sitId: 'delinquent-accounts', approach: 'pre', title: 'November dues', unit: '1A', owner: 'Owner 1A', priority: 'medium', notes: '' });
    useIssuesStore.setState(s => ({ cases: s.cases.map(c => (c.id === caseId ? { ...c, linkedInvoiceIds: [nov] } : c)) }));
    const c = useIssuesStore.getState().cases.find(x => x.id === caseId) as CaseTrackerCase;
    await useDisputesStore.getState().flagDispute({
      c, title: 'Unit 1A disputes dues', what: 'dues', unitNumber: '1A', ownerName: 'Owner 1A', origin: 'call', disputeType: 'delinquent_accounts',
      temperature: 'hostile', lead: { id: 'bm2', name: 'Jennifer Adams', title: 'Vice President', roleKey: 'vice_president' }, openedBy: 'bm3', openerName: 'David Chen', lateFeesApply: true,
    });
  });

  it('flagging pauses fees, puts the action on hold and leaves a cooling-off draft', () => {
    const dispute = useDisputesStore.getState().disputes[0];
    expect(dispute).toMatchObject({ feesPaused: true, step: 'cool_down', leadUserId: 'bm2', status: 'open' });
    expect(dispute.groundRules).toHaveLength(4);
    expect(useDisputesStore.getState().parties.map(p => p.side).sort()).toEqual(['board', 'owner']);
    expect(useDisputesStore.getState().events.map(e => e.kind)).toEqual(['flagged', 'lead_changed']);
    const c = useIssuesStore.getState().cases.find(x => x.id === caseId)!;
    expect(c.status).toBe('on-hold');
    expect(c.holdReason).toBe(HOLD_REASON(dispute.id));
    expect(c.comms[c.comms.length - 1].subject).toBe('Dispute opened. Led by the Vice President.');
  });

  it('a unit with an open dispute on one invoice still gets a late fee on a different overdue invoice', () => {
    fin().runLateFees('2027-01-05');
    expect(feesFor(nov)).toHaveLength(0);
    expect(feesFor(dec)).toHaveLength(1);
    // The other unit is untouched by the dispute.
    expect(fin().unitInvoices.filter(i => i.type === 'fee' && i.unitNumber === '1B')).toHaveLength(2);
  });

  it('closing the dispute lets the fee post on the next run and takes the action off hold', async () => {
    fin().runLateFees('2027-01-05');
    const id = useDisputesStore.getState().disputes[0].id;
    await useDisputesStore.getState().closeDispute(id, 'mistake', '', 'bm2');
    expect(useDisputesStore.getState().disputes[0]).toMatchObject({ status: 'withdrawn', feesPaused: false });
    expect(useDisputesStore.getState().disputes[0].closedAt).not.toBeNull();
    expect(useIssuesStore.getState().cases.find(x => x.id === caseId)!.status).toBe('open');
    fin().runLateFees('2027-01-06');
    expect(feesFor(nov)).toHaveLength(1);
  });

  it('never resumes a hold someone else placed', async () => {
    useIssuesStore.getState().putOnHold(caseId, 'Waiting on counsel');
    const id = useDisputesStore.getState().disputes[0].id;
    await useDisputesStore.getState().closeDispute(id, 'resolved', 'Owner withdrew', 'bm2');
    expect(useDisputesStore.getState().disputes[0].status).toBe('resolved');
    expect(useIssuesStore.getState().cases.find(x => x.id === caseId)).toMatchObject({ status: 'on-hold', holdReason: 'Waiting on counsel' });
  });

  it('collections does not open an action for the disputed invoice until the dispute closes', async () => {
    // Close the hand-opened action's claim on the unit so only the dispute stands in the way.
    useIssuesStore.setState(s => ({ cases: s.cases.map(c => (c.id === caseId ? { ...c, sitId: 'other' } : c)) }));
    expect(runCollections('2027-01-20').opened).toHaveLength(1); // 1B only
    expect(useIssuesStore.getState().cases.some(c => c.source === 'runbook' && c.unit === '1A')).toBe(false);
    await useDisputesStore.getState().closeDispute(useDisputesStore.getState().disputes[0].id, 'resolved', 'Sorted out directly', 'bm2');
    expect(runCollections('2027-01-21').opened).toHaveLength(1);
    expect(useIssuesStore.getState().cases.some(c => c.source === 'runbook' && c.unit === '1A')).toBe(true);
  });
});
