import { Maximize2, Minimize2, HelpCircle, FlaskConical } from 'lucide-react';

interface NavbarProps {
  isFullscreen: boolean;
  onToggleFullscreen: () => void;
  onOpenHowItWorks: () => void;
  onOpenTestMode: () => void;
  onScrollTop: () => void;
  isArmed: boolean;
}

export function Navbar({
  isFullscreen,
  onToggleFullscreen,
  onOpenHowItWorks,
  onOpenTestMode,
  onScrollTop,
  isArmed,
}: NavbarProps) {
  return (
    <header className="sticky top-0 z-40 border-b border-white/[0.06] bg-[#050508]/75 backdrop-blur-xl">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-2 px-3 sm:px-6">
        {/* Midnight Drop logo */}
        <button
          type="button"
          onClick={onScrollTop}
          className="group flex shrink-0 items-center gap-2 text-left focus:outline-none sm:gap-2.5"
          aria-label="Midnight Drop home"
        >
          <span className="relative flex h-8 w-8 items-center justify-center rounded-xl border border-[#8B5CF6]/40 bg-gradient-to-br from-[#8B5CF6]/30 via-[#050508] to-[#00E5FF]/25 shadow-[0_0_22px_rgba(139,92,246,0.35)] transition-transform duration-200 group-hover:scale-105 sm:h-9 sm:w-9">
            <svg viewBox="0 0 28 28" className="h-4.5 w-4.5 sm:h-5 sm:w-5" fill="none" aria-hidden="true">
              <circle cx="14" cy="14" r="10.5" stroke="url(#logoGrad)" strokeWidth="2.2" strokeOpacity="0.85" />
              <path d="M14 7.5V14L18.5 16.6" stroke="#FFFFFF" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
              <circle cx="14" cy="14" r="2.1" fill="#00E5FF" />
              <defs>
                <linearGradient id="logoGrad" x1="3" y1="3" x2="25" y2="25" gradientUnits="userSpaceOnUse">
                  <stop stopColor="#00E5FF" />
                  <stop offset="0.5" stopColor="#8B5CF6" />
                  <stop offset="1" stopColor="#FF2D95" />
                </linearGradient>
              </defs>
            </svg>
            {isArmed && (
              <span className="absolute -right-0.5 -top-0.5 h-2.5 w-2.5 rounded-full bg-[#FF2D95] shadow-[0_0_10px_#FF2D95]" />
            )}
          </span>
          <span className="font-display whitespace-nowrap text-base font-bold tracking-tight text-white sm:text-lg">
            Midnight<span className="text-neon-gradient ml-1">Drop</span>
          </span>
        </button>

        {/* Minimal nav links */}
        <nav className="flex shrink-0 items-center gap-1 sm:gap-2" aria-label="Primary navigation">
          <button
            type="button"
            onClick={onOpenHowItWorks}
            className="flex shrink-0 items-center gap-1 whitespace-nowrap rounded-lg px-2 py-2 text-xs font-medium text-white/75 transition-colors hover:bg-white/[0.06] hover:text-white sm:gap-1.5 sm:px-3.5 sm:text-sm"
            aria-label="How It Works"
          >
            <HelpCircle className="h-4 w-4 text-[#00E5FF]/80 sm:hidden" />
            <span className="hidden sm:inline">How It Works</span>
            <span className="hidden min-[400px]:inline sm:hidden">Guide</span>
          </button>

          <button
            type="button"
            onClick={onOpenTestMode}
            className="flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-[#8B5CF6]/30 bg-[#8B5CF6]/10 px-2.5 py-2 text-xs font-medium text-[#e9dfff] transition-all hover:border-[#8B5CF6]/60 hover:bg-[#8B5CF6]/20 sm:px-3.5 sm:text-sm"
          >
            <FlaskConical className="h-3.5 w-3.5 shrink-0 text-[#FF2D95]" />
            <span>Test Mode</span>
          </button>

          <button
            type="button"
            onClick={onToggleFullscreen}
            className="flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg px-2 py-2 text-xs font-medium text-white/75 transition-colors hover:bg-white/[0.06] hover:text-white sm:px-3.5 sm:text-sm"
            aria-label={isFullscreen ? 'Exit fullscreen' : 'Enter fullscreen'}
            title={isFullscreen ? 'Exit fullscreen' : 'Fullscreen countdown mode'}
          >
            {isFullscreen ? (
              <Minimize2 className="h-4 w-4 text-[#00E5FF]" />
            ) : (
              <Maximize2 className="h-4 w-4 text-white/75" />
            )}
            <span className="hidden md:inline">{isFullscreen ? 'Exit' : 'Fullscreen'}</span>
          </button>
        </nav>
      </div>
    </header>
  );
}
