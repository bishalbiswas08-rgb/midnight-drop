interface LogoProps {
  /** Shows a subtle live status dot when the countdown is armed. */
  isArmed?: boolean;
  /** Render icon mark only without wordmark. */
  compact?: boolean;
  className?: string;
}

export function Logo({ isArmed = false, compact = false, className = '' }: LogoProps) {
  return (
    <span className={`inline-flex shrink-0 items-center gap-2.5 ${className}`}>
      <span className="relative flex h-8 w-8 items-center justify-center rounded-lg border border-white/15 bg-[#111117] transition-colors duration-150 group-hover:border-white/30">
        <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" aria-hidden="true">
          <rect x="3.6" y="10.5" width="2.2" height="3" rx="0.6" fill="#F4F4F9" fillOpacity="0.62" />
          <rect x="7.2" y="8.5" width="2.2" height="7" rx="0.6" fill="#F4F4F9" fillOpacity="0.82" />
          <rect x="10.8" y="4.5" width="2.4" height="15" rx="0.6" fill="#F4F4F9" />
          <rect x="14.6" y="7.5" width="2.2" height="9" rx="0.6" fill="#F4F4F9" fillOpacity="0.82" />
          <rect x="18.2" y="10" width="2.2" height="4" rx="0.6" fill="#F4F4F9" fillOpacity="0.62" />
        </svg>
        {isArmed && (
          <span
            className="absolute -right-1 -top-1 h-2.5 w-2.5 rounded-full border-2 border-[#050508] bg-[#FF2D95]"
            title="Countdown armed"
          />
        )}
      </span>
      {!compact && (
        <span className="font-display whitespace-nowrap text-base font-semibold tracking-tight text-white sm:text-[17px]">
          Midnight <span className="font-normal text-white/65">Drop</span>
        </span>
      )}
    </span>
  );
}
