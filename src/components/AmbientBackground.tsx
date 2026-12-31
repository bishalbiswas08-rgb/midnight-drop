export function AmbientBackground() {
  return (
    <div
      className="pointer-events-none fixed inset-0 z-0 overflow-hidden bg-[var(--md-bg)]"
      aria-hidden="true"
    >
      {/* Subtle architectural dot matrix faded toward edges */}
      <div className="md-dot-grid absolute inset-0 opacity-80 [mask-image:radial-gradient(ellipse_78%_56%_at_50%_18%,#000_18%,transparent_90%)]" />

      {/* Restrained overhead studio wash — champagne warmth, zero rainbow blobs */}
      <div
        className="absolute inset-x-0 top-0 h-[520px]"
        style={{
          background:
            'radial-gradient(ellipse 65% 58% at 50% -10%, var(--md-top-glow) 0%, transparent 72%)',
        }}
      />
    </div>
  );
}
