interface LogoProps {
  /** Shows a live signal vermilion indicator when countdown is armed. */
  isArmed?: boolean;
  /** Icon mark only without wordmark. */
  compact?: boolean;
  /** Optional explicit size for loading / error surfaces. */
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

/**
 * Midnight Drop "Zero-Mark" identity:
 * An open chronograph dial meeting a synchronized waveform peak right at the
 * 12:00 signal-vermilion apex. Adapts natively across light & dark themes.
 */
export function Logo({
  isArmed = false,
  compact = false,
  size = 'md',
  className = '',
}: LogoProps) {
  const iconBox =
    size === 'lg' ? 'h-11 w-11' : size === 'sm' ? 'h-7 w-7' : 'h-8 w-8';
  const svgSize =
    size === 'lg' ? 'h-7 w-7' : size === 'sm' ? 'h-4.5 w-4.5' : 'h-5.5 w-5.5';
  const textSize =
    size === 'lg' ? 'text-xl' : size === 'sm' ? 'text-sm' : 'text-[15px]';

  return (
    <span className={`inline-flex shrink-0 items-center gap-2.5 text-[var(--md-text)] ${className}`}>
      <span
        className={`relative flex ${iconBox} items-center justify-center rounded-[7px] border border-[var(--md-border-strong)] bg-[var(--md-surface)] transition-colors duration-150 group-hover:border-[var(--md-text)]`}
      >
        <svg viewBox="0 0 32 32" className={svgSize} fill="none" aria-hidden="true">
          <path
            d="M20.2 7.2A9.75 9.75 0 1 1 11.8 7.2"
            stroke="currentColor"
            strokeWidth="2.1"
            strokeLinecap="round"
          />
          <rect x="10.4" y="14.5" width="2" height="5.5" rx="1" fill="currentColor" opacity="0.48" />
          <rect x="14.9" y="10.5" width="2.2" height="12.5" rx="1.1" fill="currentColor" />
          <rect x="19.6" y="13.5" width="2" height="7.2" rx="1" fill="currentColor" opacity="0.68" />
          <circle cx="16" cy="6.2" r="2.2" fill="var(--md-drop)" />
        </svg>
        {isArmed && (
          <span
            className="absolute -right-1 -top-1 h-2.5 w-2.5 rounded-full border-2 border-[var(--md-bg)] bg-[var(--md-drop)]"
            aria-hidden="true"
          />
        )}
      </span>
      {!compact && (
        <span className={`font-display whitespace-nowrap ${textSize} font-bold tracking-[-0.025em] text-[var(--md-text)]`}>
          Midnight Drop
        </span>
      )}
    </span>
  );
}
