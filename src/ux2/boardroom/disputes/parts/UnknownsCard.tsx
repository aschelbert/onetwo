import { useState } from 'react';
import type { DisputeUnknown } from '@/types/disputes';
import { Button, Card, INPUT, SectionLabel, Table, Td, Th, Why } from '../../../components';
import { dayLabel } from '../../../home/calendar';
import type { UnknownSuggestion } from '../defaults';

/** What the board still does not know, and who to ask. */
export default function UnknownsCard({ unknowns, suggestions, onSave, className }: { unknowns: DisputeUnknown[]; suggestions: UnknownSuggestion[]; onSave: (next: DisputeUnknown[]) => void; className?: string }) {
  const [question, setQuestion] = useState('');
  const [askWhom, setAskWhom] = useState('');
  const [answering, setAnswering] = useState<{ i: number; text: string } | null>(null);
  const open = unknowns.map((u, i) => ({ u, i })).filter(x => !x.u.answeredAt);
  const answered = unknowns.map((u, i) => ({ u, i })).filter(x => !!x.u.answeredAt);
  const add = (q: string, who: string) => { if (!q.trim() || unknowns.some(u => u.question === q.trim())) return; onSave([...unknowns, { question: q.trim(), askWhom: who.trim(), answeredAt: null, answer: '' }]); };
  const answer = () => {
    if (!answering || !answering.text.trim()) return;
    onSave(unknowns.map((u, i) => (i === answering.i ? { ...u, answer: answering.text.trim(), answeredAt: new Date().toISOString() } : u)));
    setAnswering(null);
  };
  const chips = suggestions.filter(s => !unknowns.some(u => u.question === s.question));
  return (
    <Card aria-label="What we still do not know" className={className}>
      <SectionLabel>What we still do not know</SectionLabel>
      <Why>One answer here can change the whole conversation. Ask before proposing anything.</Why>
      {open.length > 0 && (
        <Table>
          <thead><tr><Th>Question</Th><Th>Ask</Th><Th><span className="sr-only">Answer</span></Th></tr></thead>
          <tbody>
            {open.map(({ u, i }) => (
              <tr key={u.question}>
                <Td>{u.question}</Td>
                <Td className="whitespace-nowrap">{u.askWhom || <span className="text-ux2-dim">Not set</span>}</Td>
                <Td>
                  {answering?.i === i ? (
                    <form aria-label={`Answer: ${u.question}`} onSubmit={e => { e.preventDefault(); answer(); }} className="flex flex-wrap items-center gap-1.5">
                      <input aria-label="The answer" value={answering.text} onChange={e => setAnswering({ i, text: e.target.value })} className={`${INPUT} min-w-[160px] flex-1`} />
                      <Button type="submit" size="sm" variant="ghost" disabled={!answering.text.trim()}>Save</Button>
                      <Button size="sm" variant="ghost" onClick={() => setAnswering(null)}>Cancel</Button>
                    </form>
                  ) : <button type="button" onClick={() => setAnswering({ i, text: '' })} className="text-xs font-semibold text-ux2-teal hover:underline">Answered</button>}
                </Td>
              </tr>
            ))}
          </tbody>
        </Table>
      )}
      {open.length === 0 && answered.length === 0 && <p className="m-0 text-sm text-ux2-muted">Nothing listed yet.</p>}
      {answered.length > 0 && (
        <>
          <SectionLabel>Answered</SectionLabel>
          <ul className="m-0 flex list-none flex-col gap-1.5 p-0 text-sm">
            {answered.map(({ u }) => <li key={u.question}><span className="text-ux2-muted">{u.question}</span> <b className="font-semibold text-ux2-ink">{u.answer}</b> <span className="text-xs text-ux2-muted">{dayLabel(u.answeredAt!.slice(0, 10))}</span></li>)}
          </ul>
        </>
      )}
      {chips.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5">
          {chips.map(s => <button key={s.question} type="button" onClick={() => add(s.question, s.askWhom)} className="rounded-full border border-ux2-line-strong bg-white px-2.5 py-1 text-left text-xs text-ux2-ink hover:bg-ux2-surface">{s.question}</button>)}
        </div>
      )}
      <form aria-label="Add a question" onSubmit={e => { e.preventDefault(); add(question, askWhom); setQuestion(''); setAskWhom(''); }} className="flex flex-wrap items-center gap-1.5">
        <input aria-label="Question" value={question} onChange={e => setQuestion(e.target.value)} placeholder="A question to answer first" className={`${INPUT} min-w-[180px] flex-[2]`} />
        <input aria-label="Who to ask" value={askWhom} onChange={e => setAskWhom(e.target.value)} placeholder="Who to ask" className={`${INPUT} min-w-[120px] flex-1`} />
        <Button type="submit" size="sm" variant="ghost" disabled={!question.trim()}>Add</Button>
      </form>
    </Card>
  );
}
