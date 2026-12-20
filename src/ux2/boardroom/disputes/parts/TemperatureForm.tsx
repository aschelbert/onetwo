import { useState } from 'react';
import { TEMPERATURES, type Temperature } from '@/types/disputes';
import { Button, PillTabs } from '../../../components';
import { TEMPERATURE_HELP, TEMPERATURE_LABEL } from '../defaults';

/** Inline: where the temperature reads now. */
export default function TemperatureForm({ level, onSave, onCancel }: { level: Temperature; onSave: (t: Temperature) => void; onCancel: () => void }) {
  const [next, setNext] = useState<Temperature>(level);
  return (
    <form aria-label="Update the temperature" onSubmit={e => { e.preventDefault(); onSave(next); }} className="flex flex-col gap-2 rounded-[14px] border border-ux2-navy bg-white px-3.5 py-3">
      <PillTabs size="filter" surface="white" aria-label="How hot is it now?" value={next} onChange={setNext} tabs={TEMPERATURES.map(t => ({ id: t, label: TEMPERATURE_LABEL[t] }))} />
      <p className="m-0 text-xs text-ux2-muted">{TEMPERATURE_HELP[next]}</p>
      <div className="flex flex-wrap gap-2">
        <Button type="submit" size="sm" disabled={next === level}>Save</Button>
        <Button size="sm" variant="ghost" onClick={onCancel}>Cancel</Button>
      </div>
    </form>
  );
}
