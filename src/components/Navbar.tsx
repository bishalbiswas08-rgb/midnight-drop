import { Maximize2, Minimize2, HelpCircle, FlaskConical } from 'lucide-react';
import { Logo } from './Logo';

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
    <header className="sticky top-0 z-40 border-b border-white/[0.06] bg-[#050508]/80 backdrop-blur-xl">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-2 px-3 sm:px-6">
        {/* Midnight Drop logo */}
        <button
          type="button"
          onClick={onScrollTop}
          className="group flex shrink-0 items-center rounded-lg px-1 py-1 text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#00E5FF]"
          aria-label="Midnight Drop home"
        >
          <Logo isArmed={isArmed} />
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
