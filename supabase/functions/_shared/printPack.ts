// supabase/functions/_shared/printPack.ts
// A building that prints and posts its own letters ("self"). Nothing goes to
// a vendor: send-mail keeps the rendered letter as a print pack, and someone
// at the building prints it, takes it to the Post Office and records the
// posting. The building pays the Post Office at the counter.

import { sendEmail, type SendResult } from "./email.ts";
import { signLetterUrl } from "./letterStorage.ts";

export const SELF = "self";
export const SELF_LABEL = "Print and post";
export const isSelfPosted = (provider: unknown): provider is "self" => provider === SELF;

/** How long the link in the poster's email works. The pack itself stays in the app. */
export const EMAIL_LINK_SECONDS = 7 * 24 * 3600;
/** How long a link opened from the app works. */
export const APP_LINK_SECONDS = 600;

import { postingSteps } from "./printPackSteps.ts";
export { postingSteps, selfDeliveryMethod } from "./printPackSteps.ts";

const METHOD_LABEL: Record<string, string> = {
  "first-class": "First Class",
  "certified": "Certified Mail",
  "certified-return-receipt": "Certified Mail with a signed return receipt (green card)",
};

const esc = (s: string) => s.replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]!));

export interface PackEmail {
  to: { email: string; name?: string };
  buildingName: string;
  subject: string;
  recipientName: string;
  deliveryMethod: string;
  /** The stored letter. */
  path: string;
  askedBy: string;
}

/** Email the print pack to whoever posts the building's letters: a link to the PDF and what to do with it. */
export async function emailPrintPack(m: PackEmail): Promise<SendResult> {
  const url = await signLetterUrl(m.path, EMAIL_LINK_SECONDS, "letter.pdf");
  const steps = postingSteps(m.deliveryMethod);
  const method = METHOD_LABEL[m.deliveryMethod] ?? m.deliveryMethod;
  const intro = `${m.askedBy} at ${m.buildingName} has a letter for you to print and post: "${m.subject}", to ${m.recipientName}, by ${method}.`;
  const close = "The link works for 7 days. Tell the board the tracking number and the day you posted it, so they can record it; the letter does not count as mailed until then.";
  return await sendEmail({
    fromName: m.buildingName,
    to: m.to,
    subject: `To print and post: ${m.subject}`.slice(0, 200),
    text: [intro, "", `The letter (PDF): ${url}`, "", ...steps.map((s, i) => `${i + 1}. ${s}`), "", close].join("\n"),
    html: `<p>${esc(intro)}</p><p><a href="${esc(url)}">Open the letter (PDF)</a></p><ol>${steps.map(s => `<li>${esc(s)}</li>`).join("")}</ol><p>${esc(close)}</p>`,
  });
}
