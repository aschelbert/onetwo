// The dates in a mediation. All are calendar dates (YYYY-MM-DD), no clock.

export const SUBMIT_DAYS = 5;
export const EXTEND_DAYS = 5;
export const CHECKIN_DAYS = 30;

export function addDays(date: string, days: number): string {
  const [y, m, d] = date.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10);
}

/** Both owners have 5 days from the invite. */
export const defaultSubmitBy = (invitedOn: string) => addDays(invitedOn, SUBMIT_DAYS);

/** One reminder, the day before. */
export const reminderOn = (submitBy: string) => addDays(submitBy, -1);

/** Five more days, counted from the old date or from today, whichever is later. */
export const extendSubmitBy = (submitBy: string, today: string) => addDays(submitBy > today ? submitBy : today, EXTEND_DAYS);

/** The check-in comes 30 days after close. */
export const checkinOn = (closedOn: string) => addDays(closedOn, CHECKIN_DAYS);

export type SubmissionWindow =
  | 'open'          // still inside the window
  | 'remind'        // the day before: send the one reminder to whoever has not submitted
  | 'overdue'       // past the date with a side missing: extend, or close as withdrawn
  | 'complete';     // both are in

/** What the mediator may do when the date passes with a side missing. A decision is never drafted from one submission. */
export const OVERDUE_CHOICES = ['extend', 'withdraw'] as const;

/** Sent to both when a mediation is closed because a side did not submit. Names nobody. */
export const WITHDRAWN_NOTE =
  'This mediation has been closed without a decision because both sides were not received in time. Nothing either of you wrote has been shared. Either of you can ask the board to open it again.';

export function submissionWindow(input: { submitBy: string | null; today: string; submitted: number; parties: number }): SubmissionWindow {
  if (input.parties > 0 && input.submitted >= input.parties) return 'complete';
  if (!input.submitBy) return 'open';
  if (input.today > input.submitBy) return 'overdue';
  if (input.today === reminderOn(input.submitBy)) return 'remind';
  return 'open';
}
