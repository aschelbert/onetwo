import { describe, expect, it } from 'vitest';
import { invoiceRecipient } from '@/lib/services/invoicing';
import type { Unit, UnitInvoice } from '@/types/financial';

const invoice = (over: Partial<UnitInvoice>) => ({ id: 'INV-1', unitNumber: '4C', type: 'fee', description: 'Fee', amount: 10 } as UnitInvoice & typeof over);

describe('invoiceRecipient', () => {
  it('a charge to a unit goes to the unit\'s owner', () => {
    expect(invoiceRecipient(invoice({}), { owner: 'Dana Li', email: ' dana@example.com ' } as Unit)).toEqual({ name: 'Dana Li', email: 'dana@example.com', label: 'Unit 4C' });
  });

  it('an invoice on no unit goes to the payer it names, never to a unit owner', () => {
    const inv = { ...invoice({}), unitNumber: '', type: 'other', payerName: 'Harbor Movers LLC', payerEmail: 'billing@harbor.example' } as UnitInvoice;
    expect(invoiceRecipient(inv, { owner: 'Dana Li', email: 'dana@example.com' } as Unit)).toEqual({ name: 'Harbor Movers LLC', email: 'billing@harbor.example', label: 'Harbor Movers LLC' });
  });

  it('a payer with no email has none, so nothing is sent', () => {
    const inv = { ...invoice({}), unitNumber: '', type: 'other', payerName: 'Acme Insurance', payerEmail: null } as UnitInvoice;
    expect(invoiceRecipient(inv, undefined).email).toBe('');
  });
});
