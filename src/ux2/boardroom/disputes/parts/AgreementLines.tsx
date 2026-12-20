import type { AgreementLine } from '@/types/disputes';
import { Chip, Table, Td, Th } from '../../../components';

/** The first clause, to set in bold: up to the first comma, or the whole line. */
function clauses(text: string): [string, string] {
  const i = text.indexOf(',');
  return i > 0 ? [text.slice(0, i), text.slice(i)] : [text, ''];
}

/** The agreement as a table: the promise, who, when. The same for the board and the owner. */
export default function AgreementLines({ body }: { body: AgreementLine[] }) {
  return (
    <Table minWidth={0} aria-label="The agreement, line by line">
      <thead><tr><Th>The promise</Th><Th>Who</Th><Th>When</Th></tr></thead>
      <tbody>
        {body.map((l, i) => {
          const [head, rest] = clauses(l.text);
          return (
            <tr key={i} data-held={l.held || undefined}>
              <Td className="!whitespace-normal"><span className="font-semibold">{head}</span>{rest}</Td>
              <Td>{l.held ? <Chip tone="navy">Held, not traded</Chip> : l.who}</Td>
              <Td className="whitespace-nowrap">{l.when}</Td>
            </tr>
          );
        })}
      </tbody>
    </Table>
  );
}
