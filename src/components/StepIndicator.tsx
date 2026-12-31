import { Check } from 'lucide-react';

interface StepIndicatorProps {
  hasSong: boolean;
  hasDrop: boolean;
  isArmed: boolean;
  isCelebrating: boolean;
  onJumpTo: (sectionId: string) => void;
}

/** Compact mobile/tablet stage strip (desktop stages live directly inside the floating dock). */
export function StepIndicator({
  hasSong,
  hasDrop,
  isArmed,
  isCelebrating,
  onJumpTo,
}: StepIndicatorProps) {
  const steps = [
    { id: 'step-upload', num: '01', label: 'Track', done: hasSong },
    { id: 'step-drop', num: '02', label: 'Drop', done: hasSong && hasDrop },
    { id: 'step-sync', num: '03', label: 'Sync', done: hasSong && hasDrop },
    { id: 'step-arm', num: '04', label: isArmed ? 'Armed' : 'Arm', done: isArmed || isCelebrating },
  ];

  const activeIdx = isCelebrating ? 3 : isArmed ? 3 : hasSong && hasDrop ? 2 : hasSong ? 1 : 0;

  return (
    <nav
      aria-label="Setup steps"
      className="px-3 pt-4 sm:px-6 lg:hidden"
    >
      <div className="mx-auto grid max-w-6xl grid-cols-4 gap-1 rounded-[8px] border border-[var(--md-border)] bg-[var(--md-surface)] p-1">
        {steps.map((step, i) => {
          const isCurrent = i === activeIdx;
          return (
            <button
              key={step.id}
              type="button"
              onClick={() => onJumpTo(step.id)}
              aria-current={isCurrent ? 'step' : undefined}
              className={`flex min-h-[36px] items-center justify-center gap-1.5 rounded-[6px] px-2 text-xs font-medium transition-colors ${
                isCurrent
                  ? 'bg-[var(--md-surface-elevated)] text-[var(--md-text)] shadow-xs'
                  : 'text-[var(--md-text-muted)] hover:text-[var(--md-text)]'
              }`}
            >
              {step.done && !isCurrent ? (
                <Check className="h-3 w-3 shrink-0 text-[var(--md-accent)]" />
              ) : (
                <span
                  className={`font-mono-tabular text-[10px] ${
                    isCurrent && isArmed
                      ? 'text-[var(--md-drop)]'
                      : isCurrent
                        ? 'text-[var(--md-accent)]'
                        : 'text-[var(--md-text-muted)]'
                  }`}
                >
                  {step.num}
                </span>
              )}
              <span className="truncate">{step.label}</span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}
