import { Check, Disc3, Waves, Clock3, ShieldCheck, PartyPopper } from 'lucide-react';

interface StepIndicatorProps {
  hasSong: boolean;
  hasDrop: boolean;
  isArmed: boolean;
  isCelebrating: boolean;
  onJumpTo: (sectionId: string) => void;
}

export function StepIndicator({
  hasSong,
  hasDrop,
  isArmed,
  isCelebrating,
  onJumpTo,
}: StepIndicatorProps) {
  const steps = [
    { id: 'step-upload', num: 1, label: 'Upload Song', icon: Disc3, done: hasSong },
    { id: 'step-drop', num: 2, label: 'Find Drop', icon: Waves, done: hasSong && hasDrop },
    { id: 'step-sync', num: 3, label: 'Synchronize', icon: Clock3, done: hasSong && hasDrop },
    { id: 'step-arm', num: 4, label: 'Arm Countdown', icon: ShieldCheck, done: isArmed || isCelebrating },
    { id: 'step-arm', num: 5, label: 'Celebrate', icon: PartyPopper, done: isCelebrating },
  ];

  const activeIdx = isCelebrating
    ? 4
    : isArmed
      ? 3
      : hasSong && hasDrop
        ? 2
        : hasSong
          ? 1
          : 0;

  return (
    <nav
      aria-label="Setup steps"
      className="sticky top-16 z-30 border-b border-white/[0.05] bg-[#050508]/70 backdrop-blur-lg"
    >
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-1.5 overflow-x-auto px-3 py-2 [scrollbar-width:none] sm:gap-2 sm:px-6 sm:py-2.5 [&::-webkit-scrollbar]:hidden">
        {steps.map((step, i) => {
          const Icon = step.icon;
          const isCurrent = i === activeIdx;
          return (
            <button
              key={step.num}
              type="button"
              onClick={() => onJumpTo(step.id)}
              aria-current={isCurrent ? 'step' : undefined}
              className={`flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 py-1 text-[11px] font-medium transition-all sm:gap-2 sm:px-3 sm:py-1.5 sm:text-xs ${
                isCurrent
                  ? 'border-[#00E5FF]/50 bg-[#00E5FF]/12 text-white shadow-[0_0_16px_rgba(0,229,255,0.2)]'
                  : step.done
                    ? 'border-[#8B5CF6]/35 bg-[#8B5CF6]/10 text-[#e4d9ff] hover:bg-[#8B5CF6]/20'
                    : 'border-white/[0.07] bg-white/[0.02] text-white/50 hover:border-white/20 hover:text-white/80'
              }`}
            >
              <span
                className={`flex h-4.5 w-4.5 items-center justify-center rounded-full text-[10px] font-bold ${
                  step.done && !isCurrent
                    ? 'bg-[#8B5CF6] text-white'
                    : isCurrent
                      ? 'bg-[#00E5FF] text-[#050508]'
                      : 'bg-white/10 text-white/60'
                }`}
              >
                {step.done && !isCurrent ? <Check className="h-2.5 w-2.5" /> : step.num}
              </span>
              <Icon className="hidden h-3.5 w-3.5 opacity-80 md:block" />
              <span>{step.label}</span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}
