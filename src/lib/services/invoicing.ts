import { supabase } from '@/lib/supabase';
import type { UnitInvoice, Unit } from '@/types/financial';

/**
 * Sends a unit invoice to Stripe (creates Checkout session) and emails the payment link.
 * Uses supabase.functions.invoke() which auto-handles auth via the existing session.
 *
 * The Stripe account is never sent: the function uses the building's own
 * verified account from the database, and with none it emails without a pay
 * link. The `stripeConnectId` arguments below are kept for their callers and
 * are not used.
 */
// An invoice is created with a local id and gets its database id once the
// insert returns. The function that emails it needs the database id: that is
// what the payment link is saved against and what the payment is matched to.
const saves = new Map<string, Promise<string | null>>();

/** Called by the store when it starts saving a new invoice. Resolves to the saved id, or null if the save failed. */
export function trackInvoiceSave(localId: string, saved: Promise<string | null>): void {
  saves.set(localId, saved);
  saved.finally(() => setTimeout(() => saves.delete(localId), 60_000)).catch(() => {});
}

/** The id the invoice has in the database: waits for a save in flight, otherwise the id it already has. */
export async function savedInvoiceId(id: string): Promise<string | null> {
  const pending = saves.get(id);
  if (!pending) return id;
  try { return await pending; } catch { return null; }
}

export interface InvoiceEmailResult {
  sent: boolean;
  /** True when the email carries an online payment link. */
  payLink: boolean;
  /** False when the building has no verified Stripe account, which is why there is no link. */
  onlinePayments?: boolean;
  error?: string;
}

/** Who an invoice is emailed to: the unit's owner, or the vendor or outside party an invoice with no unit bills. */
export function invoiceRecipient(invoice: UnitInvoice, unit: Unit | undefined): { name: string; email: string; label: string } {
  if (!invoice.unitNumber) return { name: invoice.payerName || 'Outside party', email: (invoice.payerEmail || '').trim(), label: invoice.payerName || 'this payer' };
  return { name: unit?.owner || '', email: (unit?.email || '').trim(), label: `Unit ${invoice.unitNumber}` };
}

/**
 * Emails one invoice with a payment link, and reports what happened: to the unit's owner,
 * or to the vendor or outside party it bills, who pays without signing in.
 * Used where a person creates a charge by hand and needs to know whether the payer was told.
 */
/** What the board reads when an invoice was emailed with no pay link because the building takes no payment online. */
export const NO_PAY_LINK = 'Emailed without a pay link. Connect Stripe under Funds, Online payments, to take payment online.';

export async function emailUnitInvoice(
  invoice: UnitInvoice,
  unit: Unit | undefined,
  stripeConnectId: string | null,
  tenantId: string | null,
): Promise<InvoiceEmailResult> {
  if (!supabase) return { sent: false, payLink: false, error: 'Email is not set up in this environment.' };
  const to = invoiceRecipient(invoice, unit);
  if (!to.email) return { sent: false, payLink: false, error: invoice.unitNumber ? `No email address on file for Unit ${invoice.unitNumber}.` : `No email address for ${to.label}.` };
  if (!tenantId) return { sent: false, payLink: false, error: 'No building is selected.' };

  const invoiceId = await savedInvoiceId(invoice.id);
  if (!invoiceId) return { sent: false, payLink: false, error: 'The invoice could not be saved, so it was not emailed.' };

  try {
    const { data, error } = await supabase.functions.invoke('send-unit-invoice', {
      body: {
        invoiceId,
        unitNumber: invoice.unitNumber,
        ownerName: to.name,
        ownerEmail: to.email,
        amount: invoice.amount,
        description: invoice.description,
        type: invoice.type,
        tenantId,
      },
    });
    if (error) {
      // The function's own explanation is in the response body, when there is one.
      let detail = '';
      try { detail = (await (error as { context?: Response }).context?.json())?.error ?? ''; } catch { /* no body */ }
      return { sent: false, payLink: false, error: detail || error.message || 'The email could not be sent.' };
    }
    if (data?.success && data.emailSent) return { sent: true, payLink: !!data.paymentUrl, ...(data.onlinePayments === false ? { onlinePayments: false } : {}) };
    if (data?.emailOptedOut) return { sent: false, payLink: false, error: invoice.unitNumber ? `Unit ${invoice.unitNumber}'s owner has email turned off, so the invoice was not emailed. They can turn it back on from their Account page, or the board can from Users.` : `${to.label} has asked not to be emailed, so the invoice was not emailed.` };
    return { sent: false, payLink: false, error: data?.error || 'The email was not accepted for delivery.' };
  } catch (err) {
    return { sent: false, payLink: false, error: String(err) };
  }
}

export async function sendInvoiceToStripe(
  invoice: UnitInvoice,
  unit: Unit,
  buildingName: string,
  stripeConnectId: string | null,
  tenantId: string,
): Promise<void> {
  if (!supabase) return;

  try {
    const invoiceId = await savedInvoiceId(invoice.id);
    if (!invoiceId) return;
    const { error } = await supabase.functions.invoke('send-unit-invoice', {
      body: {
        invoiceId,
        unitNumber: invoice.unitNumber,
        ownerName: unit.owner,
        ownerEmail: unit.email,
        amount: invoice.amount,
        description: invoice.description,
        type: invoice.type,
        buildingName,
        tenantId,
      },
    });
    if (error) {
      console.error('sendInvoiceToStripe error:', error);
    }
  } catch (err) {
    console.error('sendInvoiceToStripe error:', err);
  }
}
