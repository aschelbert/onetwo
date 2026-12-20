/**
 * Print and post: a building that prints its own letters and takes them to
 * the Post Office, instead of a mail vendor. No account and no credentials;
 * the building pays at the counter. A letter sent this way is only a print
 * pack ("to-post") until someone records the posting, and it must never be
 * shown or counted as mailed before then.
 */
import { beforeEach, describe, expect, it } from 'vitest';
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { useMailStore } from '@/store/useMailStore';
import { useIssuesStore } from '@/store/useIssuesStore';
import { PrintPack } from '@/features/mail/PrintAndPost';
import MailHistory from '@/features/building/tabs/MailHistory';
import { outboxSummary, type BoardRoomSnapshot } from '@/ux2/boardroom/metrics';
import { MAIL_OPTION_IDS, MAIL_PROVIDERS, calculateMailingCost, deliveryMethodsFor, effectiveDeliveryMethod, formatMailStatus, isMailProviderAvailable, postageNote, postingSteps } from '@/types/mail';
import { postingSteps as serverSteps, selfDeliveryMethod } from '../../supabase/functions/_shared/printPackSteps';

const notice = {
  caseId: 'case-1',
  tenantId: 'demo',
  templateId: 'tpl-1',
  templateName: 'Demand Letter',
  subject: 'Past-due assessments',
  body: 'Dear Owner, your account is past due.',
  recipient: { name: 'Pat Owner', address: { line1: '1 Main St', line2: 'Unit 4B', city: 'Washington', state: 'DC', zip: '20001' } },
  deliveryMethod: 'certified-electronic-return-receipt' as const,
  pageCount: 1,
  includeReturnEnvelope: false,
  emailCopy: false,
  mergeVariables: {},
};

const store = () => useMailStore.getState();
const trail: { type: string; summary: string }[] = [];

beforeEach(() => {
  cleanup();
  trail.length = 0;
  useMailStore.setState({ mailRecords: [] });
  store().updateMailingSettings({ mailConnected: false, mailProvider: '', mailCredentialMasked: '', mailStatus: '', mailFundsLowAt: '', mailBalanceCents: null, mailBalanceRecordedAt: '', mailPosterName: '', mailPosterEmail: '' });
  useIssuesStore.setState({ cases: [], addTrailEntry: (_id: string, e: { type: string; summary: string }) => { trail.push(e); } } as never);
});

describe('print and post · what it is', () => {
  it('is the first of three options, has no credentials, and offers the mailed-back green card', () => {
    expect(MAIL_OPTION_IDS).toEqual(['self', 'docupost', 'letterstream']);
    expect(MAIL_PROVIDERS.self).toMatchObject({ selfPosted: true, credentials: [], hasStatusApi: false, portalUrl: '' });
    expect(deliveryMethodsFor('self')).toEqual(['first-class', 'certified', 'certified-return-receipt']);
    // At the counter the signed receipt is the green card; at a vendor it is the electronic one.
    expect(effectiveDeliveryMethod('certified-electronic-return-receipt', 'self')).toBe('certified-return-receipt');
    expect(effectiveDeliveryMethod('certified-return-receipt', 'docupost')).toBe('certified-electronic-return-receipt');
    expect(selfDeliveryMethod('certified-electronic-return-receipt')).toBe('certified-return-receipt');
    expect(calculateMailingCost('certified', 3, false, 'self').additionalPagesCents).toBe(0);
    expect(postageNote({ mailConnected: true, mailProvider: 'self' }, 'Maple Court')).toMatch(/pays the Post Office.*Nothing is mailed until/);
    expect(postageNote({ mailConnected: true, mailProvider: 'docupost' }, 'Maple Court')).toMatch(/Billed to Maple Court's DocuPost account/);
    expect(formatMailStatus('to-post')).toBe('To print and post');
  });

  it('LetterStream is closed to new buildings for now', () => {
    expect(isMailProviderAvailable('letterstream', new Date(2027, 5, 1))).toBe(false);
    expect(isMailProviderAvailable('docupost')).toBe(true);
    expect(isMailProviderAvailable('self')).toBe(true);
  });

  it('the app and the emailed pack give the same Post Office steps', () => {
    for (const m of ['first-class', 'certified', 'certified-return-receipt'] as const) expect(postingSteps(m)).toEqual(serverSteps(m));
    expect(postingSteps('certified-return-receipt').join(' ')).toMatch(/PS Form 3800.*PS Form 3811/);
    expect(postingSteps('certified').join(' ')).not.toMatch(/3811/);
    expect(postingSteps('first-class').join(' ')).toMatch(/stamp/);
  });
});

describe('print and post · a letter', () => {
  it('choosing it needs no credentials, and a sent letter is only a print pack until its posting is recorded', async () => {
    await store().choosePrintAndPost();
    expect(store().mailingSettings).toMatchObject({ mailConnected: true, mailProvider: 'self', mailCredentialMasked: '' });

    const rec = await store().sendNotice(notice);
    expect(rec.status).toBe('to-post');
    expect(rec.mailProvider).toBe('self');
    expect(rec.deliveryMethod).toBe('certified-return-receipt');
    expect(rec.sentAt).toBeUndefined();
    expect(rec.letterstreamJobId).toBeUndefined();
    // The action is told the letter is ready, not that it was sent.
    expect(trail.map(t => t.type)).toEqual(['note_added']);
    expect(trail[0].summary).toMatch(/ready to print and post. Not mailed yet/);

    // Certified mail needs the tracking number, a real one, and who posted it.
    await expect(store().markPosted(rec.id, { date: '2026-12-18', postedBy: 'Sam Porter' })).rejects.toThrow(/tracking number from the Post Office receipt/);
    await expect(store().markPosted(rec.id, { trackingNumber: 'abc', date: '2026-12-18', postedBy: 'Sam Porter' })).rejects.toThrow(/doesn't look like a USPS tracking number/);
    await expect(store().markPosted(rec.id, { trackingNumber: '9407 1000 0000 0000 0000 00', date: '2026-12-18', postedBy: ' ' })).rejects.toThrow(/who posted it/);
    await expect(store().markPosted(rec.id, { trackingNumber: '9407 1000 0000 0000 0000 00', date: '2999-01-01', postedBy: 'Sam Porter' })).rejects.toThrow(/day it was posted/);
    expect(store().mailRecords[0].status).toBe('to-post');

    await store().markPosted(rec.id, { trackingNumber: '9407 1000 0000 0000 0000 00', date: '2026-12-18', postedBy: 'Sam Porter' });
    const posted = store().mailRecords[0];
    expect(posted).toMatchObject({ status: 'mailed', trackingNumber: '9407100000000000000000', postedBy: 'Sam Porter' });
    expect(posted.sentAt?.slice(0, 10)).toBe('2026-12-18');
    expect(posted.statusHistory.slice(-1)[0]?.detail).toMatch(/Posted by Sam Porter, USPS tracking 9407100000000000000000/);
    expect(trail.map(t => t.type)).toEqual(['note_added', 'notice_sent']);
    // Once only.
    await expect(store().markPosted(rec.id, { trackingNumber: '9407100000000000000000', date: '2026-12-18', postedBy: 'Sam Porter' })).rejects.toThrow(/already recorded as posted/);

    // The outcome is then recorded from USPS tracking, and the signed green card filed.
    await store().recordTracking(rec.id, { status: 'delivered', date: '2026-12-21' });
    expect(store().mailRecords[0].status).toBe('delivered');
    expect(store().mailRecords[0].statusHistory.slice(-1)[0]?.detail).toMatch(/from USPS tracking/);
    await store().setGreenCard(rec.id, { id: 'ph1', name: 'card.jpg', dataUrl: 'data:image/png;base64,AAAA', addedAt: '2026-12-23T00:00:00Z', by: 'Ana' });
    expect(store().mailRecords[0].greenCard?.name).toBe('card.jpg');
    expect(store().mailRecords[0].statusHistory.slice(-1)[0]?.detail).toMatch(/Signed green card filed/);
  });

  it('a First-Class letter is recorded by its date alone', async () => {
    await store().choosePrintAndPost();
    const rec = await store().sendNotice({ ...notice, deliveryMethod: 'first-class' });
    await store().markPosted(rec.id, { date: '2026-12-18', postedBy: 'Sam Porter' });
    expect(store().mailRecords[0]).toMatchObject({ status: 'mailed', postedBy: 'Sam Porter' });
    expect(store().mailRecords[0].trackingNumber).toBeUndefined();
  });

  it('a waiting letter is not counted as sent or in transit, and costs nothing yet', async () => {
    await store().choosePrintAndPost();
    await store().sendNotice(notice);
    const o = outboxSummary({ letters: [], templates: [], mailRecords: store().mailRecords, today: '2026-12-20' } as unknown as BoardRoomSnapshot);
    expect(o.toPost).toHaveLength(1);
    expect(o.inTransit).toHaveLength(0);
    expect(o.spentCents).toBe(0);

    render(<MailHistory />);
    const history = screen.getByTestId('mail-history');
    expect(within(history).getByText('Letters sent').previousElementSibling?.textContent).toBe('0');
    expect(screen.getByTestId('mail-to-post').textContent).toMatch(/1 letter is ready to print and post, and not mailed yet/);
    expect(history.textContent).toContain('To print and post');
  });

  it('naming who posts the letters, and emailing a pack, are remembered', async () => {
    await store().choosePrintAndPost();
    const rec = await store().sendNotice(notice);
    await expect(store().emailPrintPack(rec.id)).rejects.toThrow(/Name who posts/);
    await store().setMailPoster('Sam Porter', 'sam@example.com');
    expect(await store().emailPrintPack(rec.id)).toMatch(/^Sam Porter/);
    expect(store().mailRecords[0].printPackEmailedTo).toBe('Sam Porter');
    // Leaving print and post forgets the poster with the rest of the choice.
    await store().disconnectMailProvider();
    expect(store().mailingSettings).toMatchObject({ mailConnected: false, mailProvider: '', mailPosterName: '', mailPosterEmail: '' });
  });
});

describe('print and post · the print pack', () => {
  it('says the letter is not mailed, walks through print, post and record, and turns into the record once posted', async () => {
    await store().choosePrintAndPost();
    await store().setMailPoster('Sam Porter', 'sam@example.com');
    const rec = await store().sendNotice(notice);
    const Pack = () => { const r = useMailStore(s => s.mailRecords.find(x => x.id === rec.id))!; return <PrintPack record={r} />; };
    render(<Pack />);
    const pack = document.querySelector('[data-print-pack]') as HTMLElement;
    expect(pack.getAttribute('data-print-pack-status')).toBe('to-post');
    expect(within(pack).getByRole('status').textContent).toMatch(/This letter has not been mailed yet/);
    expect(within(pack).getByRole('button', { name: 'Download the letter (PDF)' })).toBeTruthy();
    expect(within(pack).getByRole('button', { name: 'Email it to Sam Porter' })).toBeTruthy();
    expect(pack.textContent).toMatch(/Post it · Certified \+ Return Receipt/);
    expect(pack.textContent).toMatch(/PS Form 3800.*PS Form 3811/);
    expect(pack.textContent).toMatch(/The building pays the Post Office/);

    const form = within(pack).getByRole('form', { name: 'Record the posting' });
    // Whoever is named to post the letters is offered as the poster.
    expect((within(form).getByLabelText('Posted by') as HTMLInputElement).value).toBe('Sam Porter');
    await act(async () => { fireEvent.click(within(form).getByRole('button', { name: 'Mark as mailed' })); });
    expect(within(pack).getAllByRole('status').slice(-1)[0]?.textContent).toMatch(/Enter the USPS tracking number/);
    expect(store().mailRecords[0].status).toBe('to-post');

    fireEvent.change(within(form).getByLabelText('USPS tracking number'), { target: { value: '9407 1000 0000 0000 0000 00' } });
    fireEvent.change(within(form).getByLabelText('Date posted'), { target: { value: '2026-12-18' } });
    await act(async () => { fireEvent.click(within(form).getByRole('button', { name: 'Mark as mailed' })); });
    expect(store().mailRecords[0].status).toBe('mailed');
    expect(pack.getAttribute('data-print-pack-status')).toBe('mailed');
    expect(within(pack).queryByRole('form', { name: 'Record the posting' })).toBeNull();
    expect(within(pack).getByRole('link', { name: /Track with USPS · 9407100000000000000000/ }).getAttribute('href')).toContain('tools.usps.com');
    expect(within(pack).getByRole('form', { name: 'Record the outcome' })).toBeTruthy();
    // A signed-receipt letter waits for its green card.
    expect(pack.querySelector('[data-green-card]')?.getAttribute('data-green-card')).toBe('waiting');
    expect(within(pack).getByRole('button', { name: 'Attach a photo of the card' })).toBeTruthy();
    expect(within(pack).getByRole('list', { name: 'What the record shows' }).textContent).toMatch(/To print and post.*Mailed · Posted by Sam Porter/);
  });
});
