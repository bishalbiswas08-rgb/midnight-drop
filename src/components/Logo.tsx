interface LogoProps {
  /** Kept optional for call-site compatibility. */
  isArmed?: boolean;
  /** Icon mark only without wordmark. */
  compact?: boolean;
  /** Optional explicit size for header / footer / error surfaces. */
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

/** Renders the exact uploaded logo image paired with the Midnight Drop wordmark. */
export function Logo({ compact = false, size = 'md', className = '' }: LogoProps) {
  const imgClass =
    size === 'lg' ? 'h-12 w-12' : size === 'sm' ? 'h-9 w-9 sm:h-10 sm:w-10' : 'h-10 w-10';
  const textSize =
    size === 'lg' ? 'text-xl' : size === 'sm' ? 'text-sm' : 'text-[15px]';

  return (
    <span className={`inline-flex shrink-0 items-center gap-2 text-[var(--md-text)] sm:gap-2.5 ${className}`}>
      <img
        src="/midnight-drop-mark-v3.png"
        alt="Midnight Drop logo"
        className={`${imgClass} shrink-0 select-none object-contain`}
        draggable={false}
      />
      {!compact && (
        <span
          className={`font-display whitespace-nowrap ${textSize} font-extrabold tracking-[-0.025em] text-[var(--md-text)]`}
        >
          Midnight{' '}
          <span className="bg-gradient-to-r from-[var(--md-drop)] to-[var(--md-accent)] bg-clip-text text-transparent">
            Drop
          </span>
        </span>
      )}
    </span>
  );
}
