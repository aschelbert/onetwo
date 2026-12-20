import { cn } from '@/lib/formatters';

/** A wrapped group of pill buttons where one is pressed. On teal the pressed pill is white; elsewhere it is navy. */
export default function Pills<T extends string>({ options, value, onChange, label, onTeal, className }: {
  options: { id: T; label: string }[]; value: T | null; onChange: (id: T) => void; label: string; onTeal?: boolean; className?: string;
}) {
  return (
    <div role="group" aria-label={label} className={cn('flex flex-wrap gap-1.5', className)}>
      {options.map(o => {
        const on = o.id === value;
        return (
          <button
            key={o.id} type="button" aria-pressed={on} onClick={() => onChange(o.id)}
            className={cn(
              'min-h-[44px] rounded-full px-3.5 text-[13px] font-semibold transition-colors',
              onTeal
                ? on ? 'bg-white text-ux2-teal' : 'bg-white/15 text-white hover:bg-white/25'
                : on ? 'bg-ux2-navy text-white' : 'border border-ux2-line-strong bg-white text-ux2-ink hover:bg-ux2-surface',
            )}
          >
            {o.label}
          </button>
        );
      })}
    </div>
  );
}
