import type { ReactNode } from 'react';
import type { DisputeSignature } from '@/types/disputes';
import { Chip } from '../../../components';
import { dayLabel } from '../../../home/calendar';

/** One person who signs: their name, and whether they have. */
export default function SignatureRow({ label, signature, children }: { label: ReactNode; signature?: Pick<DisputeSignature, 'signedAt' | 'onPaper'>; children?: ReactNode }) {
  return (
    <div data-signature className="flex flex-col gap-1.5 border-b border-ux2-line py-2 last:border-b-0">
      <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-ux2-ink">
        <span className="min-w-0">{label}</span>
        {signature ? <Chip tone="sage">Signed {dayLabel(signature.signedAt.slice(0, 10))}{signature.onPaper ? ', on paper' : ''}</Chip> : <Chip tone="ghost">Not yet</Chip>}
      </div>
      {children}
    </div>
  );
}
