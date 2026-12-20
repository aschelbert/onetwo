export interface Expense {
  id: string;
  date: string;
  description: string;
  amount: number;
  vendor: string;
  invoice: string;
}

export interface BudgetCategory {
  id: string;
  name: string;
  budgeted: number;
  expenses: Expense[];
}

export interface ReserveItem {
  id: string;
  name: string;
  estimatedCost: number;
  currentFunding: number;
  usefulLife: number;
  lastReplaced: string;
  yearsRemaining: number;
  isContingency: boolean;
}

/** The two funds an association keeps (ASC 972): day-to-day money, and money set aside for major repairs and replacements. */
export type Fund = 'operating' | 'reserve';

export interface ChartOfAccountsEntry {
  num: string;
  name: string;
  type: 'asset' | 'liability' | 'equity' | 'income' | 'expense';
  sub: string;
  parent: string | null;
  budgetCat?: string;
  reserveItem?: string;
  /** Which fund the account belongs to; unset means the default for its code (see `fundOf`). */
  fund?: Fund;
}

export interface GLEntry {
  id: string;
  date: string;
  memo: string;
  debitAcct: string;
  creditAcct: string;
  amount: number;
  source: 'manual' | 'assessment' | 'payment' | 'expense' | 'case' | 'transfer' | 'fee' | 'refund' | 'payroll';
  sourceId: string | null;
  posted: string;
  /** Who posted it: a person's name, or the automatic job that did. Absent on entries from before this was recorded. */
  postedBy?: string;
  status: 'posted' | 'void';
}

export interface Unit {
  number: string;
  owner: string;
  email: string;
  phone: string;
  monthlyFee: number;
  votingPct: number;
  status: 'ACTIVE' | 'FOR_SALE' | 'UNDER_CONTRACT' | 'TRANSFER_PENDING';
  balance: number;
  moveIn: string | null;
  sqft: number;
  bedrooms: number;
  parking: string | null;
  payments: Array<{ date: string; amount: number; method: string; note: string }>;
  /** Fees on the unit. A fee with an `invoiceId` is a charge in the invoice register and part of `balance`; one without is from before the register and is owed on top of `balance`. */
  lateFees: Array<{ date: string; amount: number; reason: string; waived: boolean; invoiceId?: string; paid?: boolean }>;
  /** Special assessments on the unit; each is also an invoice when `invoiceId` is set. Always part of `balance`. */
  specialAssessments: Array<{ id: string; date: string; amount: number; reason: string; paid: boolean; paidDate: string | null; invoiceId?: string }>;
  stripeCustomerId?: string | null;
}

export interface BalanceSheet {
  assets: {
    operating: number;
    reserves: number;
    pettyCash: number;
    assessmentsAR: number;
    specialAR: number;
    lateFeesAR: number;
    insuranceAR: number;
    /** Owed by vendors and outside parties, on invoices that are not for a unit. */
    otherAR: number;
    prepaid: number;
    totalCurrent: number;
    totalReceivable: number;
    total: number;
  };
  liabilities: {
    payable: number;
    prepaidAssessments: number;
    deposits: number;
    accrued: number;
    total: number;
  };
  equity: {
    operatingFund: number;
    reserveFund: number;
    retained: number;
    total: number;
  };
}

export interface UnitInvoice {
  id: string;
  /** The unit charged; empty on an invoice to someone who is not a unit (see `payerName`). */
  unitNumber: string;
  /** `other`: an invoice to a vendor or outside party, never part of a unit's balance. */
  type: 'fee' | 'special_assessment' | 'monthly' | 'amenity_fee' | 'other';
  /** Who is billed when it is not a unit: a vendor or an outside party. */
  payerName?: string | null;
  payerEmail?: string | null;
  description: string;
  amount: number;
  /** sent: open (possibly part paid, see paidAmount) · paid: settled in full · overdue: open past due · void: cancelled or waived. */
  status: 'sent' | 'paid' | 'overdue' | 'void';
  createdDate: string;
  dueDate: string;
  paidDate: string | null;
  /** Paid so far; less than `amount` while a payment is partial. */
  paidAmount: number | null;
  /** Which fund a special assessment belongs to (reserve by default). */
  fund?: Fund | null;
  /** The dues invoice a late fee was charged for, so the fee is charged once. */
  forInvoiceId?: string | null;
  paymentMethod: string | null;
  stripePaymentLink: string | null;
  glEntryId: string | null;
  paymentGlEntryId: string | null;
  caseId?: string | null;
  stripeCheckoutSessionId?: string | null;
  stripePaymentIntentId?: string | null;
  refundAmount?: number | null;
  refundDate?: string | null;
  refundReason?: string | null;
  refundGlEntryId?: string | null;
  stripeRefundId?: string | null;
}

export interface UnitDocument {
  id: string;
  unitNumber: string;
  uploadedBy: string | null;
  uploadedByName: string | null;
  filename: string;
  storagePath: string;
  docType: string;
  visibleToOwner: boolean;
  createdAt: string;
  /** For an insurance document: what was read from it and confirmed by a person. */
  details?: PolicyDetails | null;
}

export interface PolicyDetails {
  carrier: string;
  policyNum: string;
  /** 'YYYY-MM-DD', or '' when not known. */
  expires: string;
  confirmedBy: string;
  confirmedOn: string;
}

export interface MoveEvent {
  id: string;
  unitNumber: string;
  moveType: 'in' | 'out';
  scheduledDate: string;
  timeWindow: string | null;
  elevatorSlot: string | null;
  depositAmount: number;
  depositStatus: 'pending' | 'collected' | 'refunded' | 'forfeited';
  accessStatus: 'pending' | 'issued' | 'revoked';
  insuranceConfirmed: boolean;
  inspectionStatus: 'pending' | 'scheduled' | 'passed' | 'failed';
  residentName: string | null;
  moverName: string | null;
  caseId: string | null;
  notes: string | null;
  createdAt: string;
}
