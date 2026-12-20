// supabase/functions/_shared/printPackSteps.ts
// What a building that posts its own letters does at the Post Office. No
// imports, so the app's tests can read it too (src/types/mail.ts carries the
// same steps for the screen).

type Method = "first-class" | "certified" | "certified-return-receipt" | "certified-electronic-return-receipt";

/**
 * What the building can really do at the counter for the method asked for.
 * The signed receipt it gets there is the green card (PS Form 3811), so an
 * electronic-receipt request becomes the green card.
 */
export const selfDeliveryMethod = (m: Method): Method => (m === "certified-electronic-return-receipt" ? "certified-return-receipt" : m);

/** What to do at the Post Office, one line per step. */
export function postingSteps(method: string): string[] {
  if (method === "first-class") {
    return [
      "Print the letter and fold it into an envelope with the address showing.",
      "Put a First-Class stamp on it and drop it in any mailbox.",
      "USPS does not track First-Class letters: record the date it was posted.",
    ];
  }
  const card = method === "certified-return-receipt";
  return [
    "Print the letter and fold it into an envelope with the address showing.",
    `Take it to a Post Office counter and ask for Certified Mail${card ? " with a Return Receipt" : ""}.`,
    `Fill in the green-and-white Certified Mail form (PS Form 3800)${card ? " and the green card (PS Form 3811), with the building's address as where the card comes back" : ""}.`,
    "Pay the clerk and keep the stamped receipt: it carries the USPS tracking number.",
    "Record the tracking number and the date it was posted.",
  ];
}
