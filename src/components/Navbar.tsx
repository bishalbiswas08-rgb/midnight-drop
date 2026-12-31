import {
  Maximize2,
  Minimize2,
  HelpCircle,
  FlaskConical,
  Headphones,
  Sun,
  Moon,
  Monitor,
  Check,
} from 'lucide-react';
import { Logo } from './Logo';
import type { ResolvedTheme, ThemePreference } from '../hooks/useTheme';

interface NavbarProps {
  isFullscreen: boolean;
  onToggleFullscreen: () => void;
  onOpenHowItWorks: () => void;
  onOpenTestMode: () => void;
  onScrollTop: () => void;
  onJumpTo: (sectionId: string) => void;
  isArmed: boolean;
  hasSong: boolean;
  isCelebrating: boolean;
  themePreference: ThemePreference;
  resolvedTheme: ResolvedTheme;
  onChangeTheme: (next: ThemePreference) => void;
}

export function Navbar({
  isFullscreen,
  onToggleFullscreen,
  onOpenHowItWorks,
  onOpenTestMode,
  onScrollTop,
  onJumpTo,
  isArmed,
  hasSong,
  isCelebrating,
  themePreference,
  resolvedTheme,
  onChangeTheme,
}: NavbarProps) {
  const stages = [
    { id: 'step-upload', num: '01', label: 'Track', done: hasSong },
    { id: 'step-drop', num: '02', label: 'Drop', done: hasSong },
    { id: 'step-sync', num: '03', label: 'Sync', done: hasSong },
    { id: 'step-arm', num: '04', label: isArmed ? 'Armed' : 'Arm', done: isArmed || isCelebrating },
  ];

  const handleCycleTheme = () => {
    if (themePreference === 'system') onChangeTheme(resolvedTheme === 'dark' ? 'light' : 'dark');
    else if (themePreference === 'light') onChangeTheme('dark');
    else onChangeTheme('system');
  };

  const ThemeIcon =
    themePreference === 'system' ? Monitor : resolvedTheme === 'dark' ? Moon : Sun;
  const themeLabel =
    themePreference === 'system'
      ? `Theme: System (${resolvedTheme})`
      : themePreference === 'dark'
        ? 'Theme: Dark'
        : 'Theme: Light';

  return (
    <header className="sticky top-0 z-40 px-3 pt-3 sm:px-6">
      <div className="md-floating-bar mx-auto flex h-13 max-w-6xl items-center justify-between gap-2 rounded-[10px] px-2.5 sm:px-3.5">
        {/* Brand */}
        <button
          type="button"
          onClick={onScrollTop}
          className="group flex shrink-0 items-center rounded-[7px] px-1 py-1 text-left"
          aria-label="Midnight Drop home"
        >
          <Logo isArmed={isArmed} size="sm" />
        </button>

        {/* Contextual stage switcher (desktop) */}
        <nav
          className="hidden items-center gap-0.5 rounded-[7px] border border-[var(--md-border)] bg-[var(--md-surface-well)] p-0.5 lg:flex"
          aria-label="Workflow stages"
        >
          {stages.map((s) => (
            <button
              key={s.id}
              type="button"
              onClick={() => onJumpTo(s.id)}
              className={`inline-flex items-center gap-1.5 rounded-[5px] px-2.5 py-1.5 text-xs font-medium transition-colors ${
                s.id === 'step-arm' && isArmed
                  ? 'bg-[var(--md-drop-soft)] text-[var(--md-drop)]'
                  : 'text-[var(--md-text-secondary)] hover:bg-[var(--md-hover-surface)] hover:text-[var(--md-text)]'
              }`}
            >
              {s.done && !(s.id === 'step-arm' && isArmed) ? (
                <Check className="h-3 w-3 text-[var(--md-accent)]" />
              ) : (
                <span
                  className={`font-mono-tabular text-[10px] ${
                    s.id === 'step-arm' && isArmed
                      ? 'text-[var(--md-drop)]'
                      : 'text-[var(--md-text-muted)]'
                  }`}
                >
                  {s.num}
                </span>
              )}
              <span>{s.label}</span>
            </button>
          ))}
        </nav>

        {/* Compact right utility actions */}
        <nav className="flex shrink-0 items-center gap-0.5 sm:gap-1" aria-label="Utility navigation">
          <button
            type="button"
            onClick={() => onJumpTo('nye-spotify')}
            className="md-btn md-btn-ghost h-8 px-2 text-xs sm:px-2.5"
            aria-label="Top New Year songs on Spotify"
            title="Top New Year songs on Spotify"
          >
            <Headphones className="h-4 w-4 text-[var(--md-success)] sm:h-3.5 sm:w-3.5" />
            <span className="hidden md:inline">Songs</span>
          </button>

          <button
            type="button"
            onClick={onOpenHowItWorks}
            className="md-btn md-btn-ghost h-8 px-2 text-xs sm:px-2.5"
            aria-label="How It Works"
            title="How It Works"
          >
            <HelpCircle className="h-4 w-4 sm:h-3.5 sm:w-3.5" />
            <span className="hidden sm:inline">Guide</span>
          </button>

          <button
            type="button"
            onClick={onOpenTestMode}
            className="md-btn md-btn-secondary h-8 px-2.5 text-xs"
          >
            <FlaskConical className="h-3.5 w-3.5 text-[var(--md-drop)]" />
            <span>Test</span>
          </button>

          <button
            type="button"
            onClick={handleCycleTheme}
            className="md-btn md-btn-ghost h-8 w-8 px-0"
            aria-label={`${themeLabel} — click to switch`}
            title={`${themeLabel} (click to cycle Light / Dark / System)`}
          >
            <ThemeIcon className="h-4 w-4" />
          </button>

          <button
            type="button"
            onClick={onToggleFullscreen}
            className="md-btn md-btn-ghost hidden h-8 w-8 px-0 sm:inline-flex"
            aria-label={isFullscreen ? 'Exit fullscreen' : 'Enter fullscreen'}
            title={isFullscreen ? 'Exit fullscreen' : 'Fullscreen mode'}
          >
            {isFullscreen ? (
              <Minimize2 className="h-4 w-4 text-[var(--md-accent)]" />
            ) : (
              <Maximize2 className="h-4 w-4" />
            )}
          </button>
        </nav>
      </div>
    </header>
  );
}
