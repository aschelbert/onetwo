import { describe, it, expect } from 'vitest';
import { applyScans, parsePush, scanStatus } from '../../supabase/functions/_shared/letterstreamCallback';

const item = (over: Record<string, unknown> = {}) => ({
  batch_id: '901', job_id: '5512', doc_id: 'AB12CD34EF', tracking_id: '92148901234567890123456789',
  scan_date: '2026-12-14 09:30:00', scan_zip: '20001', scan_facility: 'WASHINGTON DC', scan_code: '10', scan_status: 'Processed through USPS facility',
  ...over,
});

describe("LetterStream's tracking push", () => {
  it('reads line items from a list or a wrapped list, and nothing from a heartbeat', () => {
    expect(parsePush(JSON.stringify([item()]))).toHaveLength(1);
    expect(parsePush(JSON.stringify({ data: [item(), item({ doc_id: 'ZZ99' })] }))).toHaveLength(2);
    expect(parsePush(JSON.stringify({ heartbeat: true }))).toEqual([]);
    expect(parsePush('not json')).toEqual([]);
    const [s] = parsePush(JSON.stringify([item()]));
    expect(s).toMatchObject({ docId: 'AB12CD34EF', trackingId: '92148901234567890123456789', facility: 'WASHINGTON DC', zip: '20001' });
  });

  it('drops items whose doc id is not one of ours', () => {
    expect(parsePush(JSON.stringify([item({ doc_id: 'x&tenant_id=eq.1' }), item({ doc_id: '' })]))).toEqual([]);
  });

  it('names the outcome of a scan', () => {
    const st = (scan_status: string) => scanStatus(parsePush(JSON.stringify([item({ scan_status })]))[0]);
    expect(st('Delivered, Left with Individual')).toBe('delivered');
    expect(st('Out for Delivery')).toBe('in-transit');
    expect(st('Notice Left (No Authorized Recipient Available)')).toBe('in-transit');
    expect(st('Return to Sender Processed')).toBe('returned');
    expect(st('Arrived at USPS Regional Facility')).toBe('in-transit');
  });

  it('writes scans onto the letter once, in order, and never moves a delivered letter back', () => {
    const record: Record<string, any> = { id: 'mr_1', status: 'submitted', statusHistory: [{ status: 'submitted', timestamp: '2026-12-12T10:00:00.000Z', source: 'letterstream' }] };
    const scans = parsePush(JSON.stringify([
      item({ scan_date: '2026-12-16 14:00:00', scan_status: 'Delivered, Front Desk/Reception' }),
      item(),
    ]));
    const next = applyScans(record, scans)!;
    expect(next.status).toBe('delivered');
    expect(next.trackingNumber).toBe('92148901234567890123456789');
    expect(next.deliveredAt).toBe(scans[0].at);
    expect(next.statusHistory.map((h: { status: string }) => h.status)).toEqual(['submitted', 'in-transit', 'delivered']);
    // The same push again adds nothing; a late transit scan is logged but the letter stays delivered.
    expect(applyScans(next, scans)).toBeNull();
    const late = applyScans(next, parsePush(JSON.stringify([item({ scan_date: '2026-12-15 08:00:00', scan_status: 'In Transit' })])))!;
    expect(late.status).toBe('delivered');
    expect(late.statusHistory).toHaveLength(4);
  });
});
