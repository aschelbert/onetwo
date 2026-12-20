import type { Dispute } from '@/types/disputes';
import { Card, Chip, KV, Why } from '../../components';
import { closedLabel, STAGE_FOR_BOARD, stageOf } from './stage';

/**
 * What a board member who is not the mediator gets when they follow the link:
 * the title, the two units, the stage and who is mediating. Nothing else is
 * read for this page, so there is nothing else it could show.
 */
export default function MediationStatus({ dispute, units, mediatorName, onBack }: { dispute: Dispute; units: string[]; mediatorName: string; onBack: () => void }) {
  const stage = stageOf(dispute);
  return (
    <div data-page="ux2-boardroom-mediation-status" className="flex flex-col gap-5">
      <nav aria-label="Breadcrumb" className="flex flex-wrap items-center gap-2 text-sm text-ux2-muted">
        <button type="button" onClick={onBack} className="font-semibold text-ux2-teal hover:underline">Current Actions</button><span>/</span><span className="text-ux2-ink">Mediation</span>
      </nav>
      <Card tone="white" aria-label="Sealed mediation" className="max-w-[640px]">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <h1 className="font-display text-xl font-semibold text-ux2-ink">{dispute.title}</h1>
          <Chip tone={stage === 'closed' ? 'sage' : 'navy'}>{stage === 'closed' ? closedLabel(dispute.status) : STAGE_FOR_BOARD[stage]}</Chip>
        </div>
        <div>
          {units.length > 0 && <KV label="Between">{units.map(u => `Unit ${u}`).join(' and ')}</KV>}
          <KV label="Mediator">{mediatorName}</KV>
        </div>
        <Why>This is a sealed mediation. Only the mediator can open it.</Why>
      </Card>
    </div>
  );
}
