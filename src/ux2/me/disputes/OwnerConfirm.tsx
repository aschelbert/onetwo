import { useState } from 'react';
import { Button, Field, Inner, Why } from '../../components';
import type { OwnerConcern } from './ownerView';

/** "Did we get this right?" The owner answers before anyone proposes anything. */
export default function OwnerConfirm({ concern, onAnswer, onClose }: { concern: OwnerConcern; onAnswer: (ok: boolean, correction: string) => Promise<boolean>; onClose: () => void }) {
  // Kept from the first render: after "Not quite" the summary is taken back, and the thank-you still needs the lead's name.
  const [summary] = useState(concern.summary);
  const [notQuite, setNotQuite] = useState(false);
  const [text, setText] = useState('');
  const [answered, setAnswered] = useState<null | 'right' | 'not_quite'>(null);
  const [failed, setFailed] = useState(false);
  const lead = summary?.leadFirst ?? 'The board';
  const answer = async (ok: boolean) => {
    setFailed(false);
    if (await onAnswer(ok, text.trim())) setAnswered(ok ? 'right' : 'not_quite'); else setFailed(true);
  };

  if (answered) {
    return (
      <div className="flex flex-col gap-2">
        <p role="status" className="m-0 text-sm text-ux2-ink">{answered === 'right' ? `Thank you. ${lead} will be in touch.` : `Thank you. ${lead} will read this and send a corrected version.`}</p>
        <div><Button size="sm" variant="ghost" onClick={onClose}>Close</Button></div>
      </div>
    );
  }
  if (!summary) return <p className="m-0 text-sm text-ux2-muted">There is nothing to review right now.</p>;
  return (
    <div className="flex flex-col gap-3">
      <h3 className="m-0 font-display text-xl font-semibold text-ux2-ink">{concern.firstName ? `${concern.firstName}, did` : 'Did'} we get this right?</h3>
      <p className="m-0 text-sm text-ux2-muted">From {lead}{summary.leadTitle ? `, ${summary.leadTitle}` : ''}. Before anyone proposes anything, here is what I heard from you.</p>
      {summary.lines.map((l, i) => <Inner key={i} className="text-sm text-ux2-ink">{l}</Inner>)}
      <div className="flex flex-wrap gap-2">
        <Button onClick={() => { void answer(true); }}>That's right</Button>
        <Button variant="ghost" aria-expanded={notQuite} onClick={() => setNotQuite(true)}>Not quite</Button>
        <Button variant="ghost" onClick={onClose}>Later</Button>
      </div>
      {notQuite && (
        <div className="flex flex-col gap-2">
          <Field label="What did we miss or get wrong?"><textarea value={text} onChange={e => setText(e.target.value)} rows={3} className="w-full rounded-[14px] border border-ux2-line-strong bg-white px-3.5 py-2 text-sm font-normal text-ux2-ink" /></Field>
          <div><Button size="sm" disabled={!text.trim()} onClick={() => { void answer(false); }}>Send my correction</Button></div>
        </div>
      )}
      {failed && <p role="alert" className="m-0 text-sm text-ux2-red-ink">That could not be sent. Try again.</p>}
      <Why>Nothing is decided until you and the board both confirm it in writing.</Why>
    </div>
  );
}
