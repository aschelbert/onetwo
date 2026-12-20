// ─── Mail Types ─────────────────────────────────────────────
// Printed mail goes through a vendor the building holds its own account
// with (DocuPost or LetterStream) and pays directly; the app only pushes
// letters into that account. Or the building prints and posts its own
// letters ('self'): no vendor and no account, it pays the Post Office at the
// counter and records each posting.

export type MailProviderId = 'docupost' | 'letterstream' | 'self';

/** The building prints and posts its own letters. */
export const SELF_POSTED = 'self' as const;
export const isSelfPosted = (p: MailProviderId | '' | null | undefined): boolean => p === SELF_POSTED;
/** The picker's order: the free option first, then the vendors. */
export const MAIL_OPTION_IDS: MailProviderId[] = ['self', 'docupost', 'letterstream'];

export interface MailProviderInfo {
  id: MailProviderId;
  label: string;
  /** One line for the picker. */
  tagline: string;
  /** Where the building opens its own account (LetterStream's comes from the server: our partner link). */
  signupUrl: string;
  portalUrl: string;
  /** Which credentials the vendor issues. */
  credentials: ('apiId' | 'apiKey')[];
  /** Where in the vendor's site the credentials are found. */
  credentialHint: string;
  /** How the building pays the vendor. */
  billing: string;
  /** Whether the app can read tracking back from the vendor. */
  hasStatusApi: boolean;
  /** Letters only go out from a prepaid balance, so a low balance stops the mail. */
  prepaid: boolean;
  /** The delivery methods the vendor really offers. */
  methods: MailDeliveryMethod[];
  /** How the sender gets the return receipt. */
  receiptNote: string;
  /** Where in the vendor's site a letter's USPS tracking number is found. */
  trackingHint: string;
  /** Where in the vendor's site the balance is shown. */
  balanceHint: string;
  /** First local day (YYYY-MM-DD) a building can pick the vendor; open already when absent. The server enforces the same day (supabase/functions/_shared/mailProvider.ts). */
  availableFrom?: string;
  /** Not open to new buildings at all for now, whatever the day. A building already on it keeps it. */
  closed?: boolean;
  /** Shown on the picker while it cannot be picked. */
  comingLabel?: string;
  /** Not a vendor: the building prints and posts the letter itself. */
  selfPosted?: boolean;
}

export const MAIL_PROVIDERS: Record<MailProviderId, MailProviderInfo> = {
  self: {
    id: 'self',
    label: 'Print and post',
    tagline: 'The app makes each letter ready to print; someone at the building posts it and records the tracking number',
    signupUrl: '',
    portalUrl: '',
    credentials: [],
    credentialHint: '',
    billing: 'Paid by the building at the Post Office, letter by letter',
    hasStatusApi: false,
    prepaid: false,
    selfPosted: true,
    // At the counter the signed receipt is the green card (PS Form 3811), which comes back by mail.
    methods: ['first-class', 'certified', 'certified-return-receipt'],
    receiptNote: 'The signed green card (PS Form 3811) comes back to the building by mail. Attach a photo of it to the letter so the proof sits with the record.',
    trackingHint: 'the Post Office receipt',
    balanceHint: '',
  },
  docupost: {
    id: 'docupost',
    label: 'DocuPost',
    tagline: 'Open an account in minutes, fund it from $10, letters go out at once',
    signupUrl: 'https://docupost.com/',
    portalUrl: 'https://app.docupost.com/',
    credentials: ['apiKey'],
    credentialHint: 'Account settings → Developer → Generate API Token',
    billing: 'Prepaid balance on the building\'s DocuPost account; each letter is deducted when sent',
    hasStatusApi: false,
    prepaid: true,
    // DocuPost has no mailed-back green card: its return receipt is USPS's electronic one.
    methods: ['first-class', 'certified', 'certified-electronic-return-receipt'],
    receiptNote: "DocuPost's return receipt is USPS's Electronic Return Receipt, with the same legal standing as the green card. Once the letter is delivered, request the proof of delivery (signature, address, date and time) from the USPS tracking page.",
    trackingHint: 'Letters → the letter → Letter Details',
    balanceHint: 'Funds',
  },
  letterstream: {
    id: 'letterstream',
    label: 'LetterStream',
    tagline: 'HOA mail specialist with signed return receipts in the account; needs our partner link',
    signupUrl: '',
    portalUrl: 'https://secure.letterstream.com/',
    credentials: ['apiId', 'apiKey'],
    credentialHint: 'My Account → API Information (only accounts opened through the partner link have it)',
    billing: 'Paid in the building\'s LetterStream account per letter, or from a prepaid balance',
    hasStatusApi: true,
    prepaid: false,
    // LetterStream has no mailed-back green card either: its certified mail carries the Electronic Return Receipt.
    methods: ['first-class', 'certified', 'certified-electronic-return-receipt'],
    receiptNote: "LetterStream's return receipt is USPS's Electronic Return Receipt. The signature is kept with the letter in the building's LetterStream account.",
    trackingHint: 'the job in the LetterStream account',
    balanceHint: 'My Account',
    // Closed to new buildings until LetterStream confirms each building can hold its own account.
    closed: true,
    comingLabel: 'Not open yet',
  },
};

export const DEFAULT_MAIL_PROVIDER: MailProviderId = 'docupost';

/** Whether a building can pick the vendor yet. A vendor with a start day opens at local midnight on it. */
export const isMailProviderAvailable = (id: MailProviderId, now: Date = new Date()): boolean => {
  if (MAIL_PROVIDERS[id].closed) return false;
  const from = MAIL_PROVIDERS[id].availableFrom;
  if (!from) return true;
  const [y, m, d] = from.split('-').map(Number);
  return now.getTime() >= new Date(y, m - 1, d).getTime();
};

/** The vendor a picker starts on: the saved one if it is connected or open, otherwise the default. */
export const initialMailProvider = (s: { mailProvider: MailProviderId | ''; mailConnected: boolean }): MailProviderId =>
  s.mailProvider && (s.mailConnected || isMailProviderAvailable(s.mailProvider)) ? s.mailProvider : DEFAULT_MAIL_PROVIDER;

export type MailDeliveryMethod =
  | 'first-class'
  | 'certified'
  | 'certified-return-receipt'
  | 'certified-electronic-return-receipt';

export type MailStatus =
  | 'draft'
  | 'approved'
  /** A print pack is made; the building has not posted the letter yet. */
  | 'to-post'
  | 'awaiting-payment'
  | 'submitted'
  | 'processing'
  | 'mailed'
  | 'in-transit'
  | 'delivered'
  | 'returned'
  | 'failed';

export interface PostalAddress {
  line1: string;
  line2?: string;
  city: string;
  state: string;
  zip: string;
  country?: string;
}

export interface MailStatusEvent {
  status: MailStatus;
  timestamp: string;
  source: string;
  detail?: string;
}

export interface CostBreakdown {
  baseCostCents: number;
  additionalPagesCents: number;
  returnEnvelopeCents: number;
  totalCents: number;
}

export interface MailRecord {
  id: string;
  /** The vendor's own id for the letter (either vendor's), when it gives one. Not a tracking number. */
  letterstreamJobId?: string;
  /** USPS tracking number: read back from LetterStream, or recorded by the board from DocuPost. */
  trackingNumber?: string;
  /** Who sent it. */
  sentBy?: string;
  caseId: string;
  stepId?: string;
  tenantId: string;
  templateId: string;
  templateName: string;
  recipient: {
    name: string;
    address: PostalAddress;
  };
  sender: {
    name: string;
    address: PostalAddress;
  };
  deliveryMethod: MailDeliveryMethod;
  status: MailStatus;
  statusHistory: MailStatusEvent[];
  cost: CostBreakdown;
  pageCount: number;
  includeReturnEnvelope: boolean;
  emailCopy: boolean;
  emailAddress?: string;
  /** Which vendor the letter went to. */
  mailProvider?: MailProviderId;
  /** The building's dashboard at the vendor, where the letter is paid for and tracked. */
  letterstreamPortalUrl?: string;
  mergeVariables: Record<string, string>;
  createdAt: string;
  sentAt?: string;
  deliveredAt?: string;
  /** Print and post: where the letter's PDF is kept (opened through the mail-print-pack function). */
  printPackPath?: string;
  /** Print and post: who the print pack was last emailed to. */
  printPackEmailedTo?: string;
  /** Print and post: who took it to the Post Office. */
  postedBy?: string;
  /** Print and post: a photo of the signed green card, once it comes back. */
  greenCard?: MailPhoto;
}

/** A stored photo (the same shape as src/lib/services/photos.ts Photo). */
export interface MailPhoto {
  id: string;
  name: string;
  path?: string;
  dataUrl?: string;
  addedAt: string;
  by: string;
}

export interface MailingSettings {
  enabled: boolean;
  /** The building's own vendor account is connected (credentials on file, server side). */
  mailConnected: boolean;
  /** Which vendor; '' until connected. */
  mailProvider: MailProviderId | '';
  /** Masked credential, e.g. ••••1234. The secret never reaches the browser. */
  mailCredentialMasked: string;
  mailConnectedAt: string;
  /** 'verified' | 'unverified' | 'invalid' | '' */
  mailStatus: string;
  /** When the vendor last refused a letter for lack of funds; '' once a letter has gone through since. */
  mailFundsLowAt: string;
  /** The vendor balance a board member last recorded, in cents; null when none is recorded. */
  mailBalanceCents: number | null;
  mailBalanceRecordedAt: string;
  /** Print and post: who is emailed every print pack; '' when nobody is named. */
  mailPosterName: string;
  mailPosterEmail: string;
  /** LetterStream's partner sign-up link, from the server; '' until configured. */
  letterstreamPartnerUrl: string;
  senderAddress: PostalAddress;
  senderName: string;
  defaultDeliveryMethod: MailDeliveryMethod;
  enableEmailCopy: boolean;
  glAccountPostage: string;
}

// ─── Pricing (cents) ─────────────────────────────────────
// Estimates only, from each vendor's published per-piece rates. The vendor
// sets the real price and charges the building's own account for it; the app
// never bills postage.

export const ESTIMATE_NOTE = "Estimate. The mail vendor prices the letter and bills the building's own account.";
export const SELF_ESTIMATE_NOTE = 'Estimate from USPS counter prices, which change. The building pays the Post Office when the letter is posted.';
export const estimateNoteFor = (provider: MailProviderId | '' | undefined): string => (isSelfPosted(provider) ? SELF_ESTIMATE_NOTE : ESTIMATE_NOTE);

/** The vendor's name for copy, or a neutral phrase before one is connected. */
export const mailProviderLabel = (s: Pick<MailingSettings, 'mailProvider'>): string => (s.mailProvider ? MAIL_PROVIDERS[s.mailProvider].label : 'the mail vendor');

/** Under an estimate: who is paid, for the building's current choice. */
export function postageNote(s: Pick<MailingSettings, 'mailProvider' | 'mailConnected'>, senderName: string): string {
  if (!s.mailConnected || !s.mailProvider) return ESTIMATE_NOTE;
  if (isSelfPosted(s.mailProvider)) return `${SELF_ESTIMATE_NOTE} Nothing is mailed until someone posts it and records the tracking number.`;
  return `${ESTIMATE_NOTE} Billed to ${senderName}'s ${MAIL_PROVIDERS[s.mailProvider].label} account.`;
}

/** Who carries the letter, for a sentence: the vendor's name, or the building itself. */
export const mailCarrierPhrase = (s: Pick<MailingSettings, 'mailProvider'>): string => (isSelfPosted(s.mailProvider) ? 'the building, at the Post Office' : mailProviderLabel(s));

/** Per-piece estimates in cents, by vendor. First page included in the base; extra pages added. */
export const PROVIDER_PRICING: Record<MailProviderId, Record<string, number>> = {
  // USPS retail: a First-Class stamp, the Certified Mail fee, and the Return Receipt (green card) fee.
  // Estimates; the clerk's price on the day is what the building pays.
  self: {
    'first-class': 78,
    'certified': 608,
    'certified-return-receipt': 1048,
    'certified-electronic-return-receipt': 1048,
    additionalPage: 0,
    returnEnvelope: 0,
    returnEnvelopeStamped: 0,
  },
  // DocuPost: 95¢ letter + 30¢ B&W page + 23¢ First Class upgrade; Certified upgrade $10.25.
  // Certified + return receipt adds USPS's return receipt fee on top; shown as the certified rate plus that.
  docupost: {
    'first-class': 148,
    'certified': 1173,
    'certified-return-receipt': 1538,
    'certified-electronic-return-receipt': 1538,
    additionalPage: 30,
    returnEnvelope: 0,
    returnEnvelopeStamped: 0,
  },
  // LetterStream's published per-piece rates.
  letterstream: {
    'first-class': 123,
    'certified': 834,
    'certified-return-receipt': 1116,
    'certified-electronic-return-receipt': 1116,
    additionalPage: 12,
    returnEnvelope: 15,
    returnEnvelopeStamped: 98,
  },
};

export const pricingFor = (provider: MailProviderId | '' | undefined): Record<string, number> => PROVIDER_PRICING[provider || DEFAULT_MAIL_PROVIDER];

/** The default vendor's estimates, for screens that quote before a vendor is chosen. */
export const PRICING: Record<string, number> = PROVIDER_PRICING[DEFAULT_MAIL_PROVIDER];

// ─── Utilities ───────────────────────────────────────────

const ALL_METHODS: MailDeliveryMethod[] = ['first-class', 'certified', 'certified-return-receipt', 'certified-electronic-return-receipt'];

/** The delivery methods to offer: the connected vendor's, or every one before a vendor is chosen. */
export const deliveryMethodsFor = (provider: MailProviderId | '' | undefined): MailDeliveryMethod[] => (provider ? MAIL_PROVIDERS[provider].methods : ALL_METHODS);

/**
 * The method the vendor will really use for the one asked for. Neither vendor
 * mails back a green card, so a green-card request goes, and is recorded, as
 * the electronic return receipt. A building posting its own letters gets the
 * green card at the counter, so there it is the other way round. The server
 * applies the same rule.
 */
export function effectiveDeliveryMethod(method: MailDeliveryMethod, provider: MailProviderId | '' | undefined): MailDeliveryMethod {
  if (!provider || MAIL_PROVIDERS[provider].methods.includes(method)) return method;
  if (isSelfPosted(provider)) return method === 'certified-electronic-return-receipt' ? 'certified-return-receipt' : method;
  return method === 'certified-return-receipt' ? 'certified-electronic-return-receipt' : method;
}

export const hasReturnReceipt = (m: MailDeliveryMethod): boolean => m === 'certified-return-receipt' || m === 'certified-electronic-return-receipt';

/** A USPS tracking number as typed, without spaces or dashes; '' when it cannot be one. */
export function cleanTrackingNumber(s: string): string {
  const t = s.replace(/[\s-]/g, '').toUpperCase();
  return /^[A-Z0-9]{10,34}$/.test(t) ? t : '';
}

export const uspsTrackingUrl = (trackingNumber: string): string => `https://tools.usps.com/go/TrackConfirmAction?tLabels=${encodeURIComponent(trackingNumber)}`;

/** Statuses a letter can no longer move on from. */
/** Statuses in which nothing has gone out yet. */
export const MAIL_NOT_OUT: MailStatus[] = ['draft', 'approved', 'to-post', 'failed'];

/** What to do at the Post Office for a letter the building posts itself (the server emails the same steps). */
export function postingSteps(method: MailDeliveryMethod): string[] {
  if (method === 'first-class') {
    return [
      'Print the letter and fold it into an envelope with the address showing.',
      'Put a First-Class stamp on it and drop it in any mailbox.',
      'USPS does not track First-Class letters: record the date it was posted.',
    ];
  }
  const card = method === 'certified-return-receipt';
  return [
    'Print the letter and fold it into an envelope with the address showing.',
    `Take it to a Post Office counter and ask for Certified Mail${card ? ' with a Return Receipt' : ''}.`,
    `Fill in the green-and-white Certified Mail form (PS Form 3800)${card ? " and the green card (PS Form 3811), with the building's address as where the card comes back" : ''}.`,
    'Pay the clerk and keep the stamped receipt: it carries the USPS tracking number.',
    'Record the tracking number and the date it was posted.',
  ];
}

export const MAIL_ENDED: MailStatus[] = ['delivered', 'returned', 'failed'];

export function formatMailStatus(s: MailStatus): string {
  return { 'draft': 'Draft', 'approved': 'Approved', 'to-post': 'To print and post', 'awaiting-payment': 'Awaiting payment', 'submitted': 'Submitted', 'processing': 'Processing', 'mailed': 'Mailed', 'in-transit': 'In transit', 'delivered': 'Delivered', 'returned': 'Returned', 'failed': 'Failed' }[s] ?? s;
}

/**
 * About what is left in the vendor account: the balance a board member
 * recorded, less the estimated postage of letters sent since. Null when no
 * balance is recorded. An estimate only; the vendor's own page has the figure.
 */
export function estimatedBalance(
  s: Pick<MailingSettings, 'mailBalanceCents' | 'mailBalanceRecordedAt' | 'mailProvider'>,
  records: Pick<MailRecord, 'status' | 'cost' | 'sentAt' | 'createdAt' | 'mailProvider'>[],
): { remainingCents: number; spentCents: number; letters: number } | null {
  if (s.mailBalanceCents == null || !s.mailBalanceRecordedAt) return null;
  const since = records.filter(r => r.status !== 'failed' && r.status !== 'draft' && r.status !== 'approved'
    && (!r.mailProvider || r.mailProvider === s.mailProvider)
    && (r.sentAt || r.createdAt) > s.mailBalanceRecordedAt);
  const spentCents = since.reduce((t, r) => t + (r.cost?.totalCents ?? 0), 0);
  return { remainingCents: s.mailBalanceCents - spentCents, spentCents, letters: since.length };
}

export function calculateMailingCost(
  method: MailDeliveryMethod,
  pageCount: number,
  includeReturnEnvelope: boolean,
  provider?: MailProviderId | '',
): CostBreakdown {
  const p = pricingFor(provider);
  const baseCostCents = p[method] || 0;
  const additionalPagesCents = Math.max(0, pageCount - 1) * p.additionalPage;
  const returnEnvelopeCents = includeReturnEnvelope ? p.returnEnvelope : 0;
  const totalCents = baseCostCents + additionalPagesCents + returnEnvelopeCents;
  return { baseCostCents, additionalPagesCents, returnEnvelopeCents, totalCents };
}

export function formatDeliveryMethod(method: MailDeliveryMethod): string {
  switch (method) {
    case 'first-class': return 'First Class';
    case 'certified': return 'Certified Mail';
    case 'certified-return-receipt': return 'Certified + Return Receipt';
    case 'certified-electronic-return-receipt': return 'Certified + Electronic Return Receipt';
  }
}

export function getRecommendedDeliveryMethod(
  letterCategory: string,
  _jurisdiction?: string,
): { method: MailDeliveryMethod; reason: string } {
  if (letterCategory === 'violation') {
    return {
      method: 'certified-electronic-return-receipt',
      reason: 'Certified mail with return receipt recommended for violation notices to establish proof of delivery',
    };
  }
  if (letterCategory === 'collection') {
    return {
      method: 'certified',
      reason: 'Certified mail recommended for collection notices per association collection policy',
    };
  }
  if (letterCategory === 'notice') {
    return {
      method: 'certified',
      reason: 'Certified mail recommended for formal notices to ensure documented delivery',
    };
  }
  return {
    method: 'first-class',
    reason: 'First class mail is sufficient for general correspondence',
  };
}
