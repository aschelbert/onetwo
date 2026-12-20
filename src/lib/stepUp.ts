// Asking again for the authenticator code before a high-risk action.
//
// A refund, or a change to where the building is paid out, is refused by its
// edge function unless the code was entered in the last ten minutes. The
// function answers 403 with code `mfa_recent_required`; the app then asks for
// the code and sends the same request again. This happens underneath every
// edge function call (see supabase.ts), so no screen has to know about it.

type Asker = () => Promise<boolean>;

let asker: Asker | null = null;
let pending: Promise<boolean> | null = null;

/** The prompt registers itself here when it mounts. */
export function setStepUpAsker(fn: Asker | null): void { asker = fn; }

/** Shows the prompt; resolves true once a correct code has been entered. Several requests share one prompt. */
export function askForFreshCode(): Promise<boolean> {
  if (!asker) return Promise.resolve(false);
  if (!pending) pending = asker().finally(() => { pending = null; });
  return pending;
}

export const isFunctionCall = (url: string): boolean => url.includes('/functions/v1/');

/** True when a response says "enter your code again first". Leaves the response readable. */
export async function wantsFreshCode(res: Response): Promise<boolean> {
  if (res.status !== 403) return false;
  try {
    const body = await res.clone().json();
    return body?.code === 'mfa_recent_required';
  } catch {
    return false;
  }
}

/**
 * Runs an edge function request; if it is refused for want of a fresh code,
 * asks for one and runs it once more with the session that code produced.
 * Cancelling the prompt hands back the refusal, so the caller reports it as
 * it would any other failure.
 */
export async function withFreshCode(
  send: (init?: RequestInit) => Promise<Response>,
  init: RequestInit | undefined,
  currentToken: () => Promise<string | null>,
  ask: () => Promise<boolean> = askForFreshCode,
): Promise<Response> {
  const first = await send(init);
  if (!(await wantsFreshCode(first))) return first;
  if (init?.body != null && typeof init.body !== 'string') return first;
  if (!(await ask())) return first;
  const token = await currentToken();
  if (!token) return first;
  const headers = new Headers(init?.headers);
  headers.set('Authorization', `Bearer ${token}`);
  return send({ ...init, headers });
}
