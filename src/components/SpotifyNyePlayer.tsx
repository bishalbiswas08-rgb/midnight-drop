import { useMemo, useState } from 'react';
import {
  AlignLeft,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  Headphones,
  Info,
  Link2,
  Music2,
  Play,
} from 'lucide-react';
import type { ResolvedTheme } from '../hooks/useTheme';

type TrackCategory = 'all' | 'drops' | 'classics' | 'iconic';

interface SpotifyTrack {
  id: string;
  title: string;
  artist: string;
  category: Exclude<TrackCategory, 'all'>;
  vibe: string;
}

const NYE_TRACKS: SpotifyTrack[] = [
  {
    id: '0VjIjW4GlUZAMYd2vXMi3b',
    title: 'Blinding Lights',
    artist: 'The Weeknd',
    category: 'iconic',
    vibe: 'Neon synth anthem',
  },
  {
    id: '0DiWol3AO6WpXZgp0goxAV',
    title: 'One More Time',
    artist: 'Daft Punk',
    category: 'drops',
    vibe: 'Midnight dancefloor classic',
  },
  {
    id: '5UqCQaDshqbIk3pkhy4Pjg',
    title: 'Levels (Radio Edit)',
    artist: 'Avicii',
    category: 'drops',
    vibe: 'Festival hands-up drop',
  },
  {
    id: '5tALkmrC4bRfrSDLimAzuq',
    title: "Don't You Worry Child",
    artist: 'Swedish House Mafia',
    category: 'drops',
    vibe: 'Anthemic crowd chorus',
  },
  {
    id: '0lHAMNU8RGiIObScrsRgmP',
    title: 'Titanium (feat. Sia)',
    artist: 'David Guetta',
    category: 'drops',
    vibe: 'Big-room buildup & drop',
  },
  {
    id: '1gihuPhrLraKYrJMAEONyc',
    title: 'Feel So Close (Radio Edit)',
    artist: 'Calvin Harris',
    category: 'drops',
    vibe: 'Euphoric stadium lift',
  },
  {
    id: '1eyzqe2QqGZUmfcPZtrIyt',
    title: 'Midnight City',
    artist: 'M83',
    category: 'iconic',
    vibe: 'Pure midnight energy',
  },
  {
    id: '4lCv7b86sLynZbXhfScfm2',
    title: 'Firework',
    artist: 'Katy Perry',
    category: 'classics',
    vibe: 'Big-sky NYE sing-along',
  },
  {
    id: '5T8EDUDqKcs6OSOwEsfqG7',
    title: "Don't Stop Me Now",
    artist: 'Queen',
    category: 'classics',
    vibe: 'Timeless party energy',
  },
  {
    id: '30XzR4gdf1rxYh7exspvvV',
    title: 'Happy New Year',
    artist: 'ABBA',
    category: 'classics',
    vibe: 'New Year midnight tradition',
  },
  {
    id: '18AXbzPzBS8Y3AkgSxzJPb',
    title: 'In the Air Tonight',
    artist: 'Phil Collins',
    category: 'iconic',
    vibe: 'Legendary drum break',
  },
  {
    id: '3DK6m7It6Pw857FcQftMds',
    title: 'Runaway',
    artist: 'Kanye West',
    category: 'iconic',
    vibe: 'Iconic piano intro',
  },
];

const CATEGORIES: Array<{ id: TrackCategory; label: string }> = [
  { id: 'all', label: 'All Picks' },
  { id: 'drops', label: 'Festival Drops' },
  { id: 'classics', label: 'NYE Classics' },
  { id: 'iconic', label: 'Iconic Moments' },
];

type EmbedKind = 'track' | 'playlist' | 'album';

interface CustomEmbed {
  kind: EmbedKind;
  id: string;
  sourceUrl: string;
}

/**
 * Strictly parse only official open.spotify.com track/playlist/album links
 * so the iframe `src` can never point to an arbitrary origin or path.
 */
function parseSpotifyUrl(input: string): CustomEmbed | null {
  const trimmed = input.trim();
  if (!trimmed) return null;

  const uriMatch = trimmed.match(/^spotify:(track|playlist|album):([A-Za-z0-9]{22})$/);
  if (uriMatch) {
    const kind = uriMatch[1] as EmbedKind;
    const id = uriMatch[2];
    return { kind, id, sourceUrl: `https://open.spotify.com/${kind}/${id}` };
  }

  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:' || parsed.hostname !== 'open.spotify.com') {
      return null;
    }
    const match = parsed.pathname.match(
      /^(?:\/intl-[a-z]{2}(?:-[a-z]{2})?)?\/(track|playlist|album)\/([A-Za-z0-9]{22})\/?$/i
    );
    if (!match) return null;
    const kind = match[1].toLowerCase() as EmbedKind;
    const id = match[2];
    return { kind, id, sourceUrl: `https://open.spotify.com/${kind}/${id}` };
  } catch {
    return null;
  }
}

interface SpotifyNyePlayerProps {
  resolvedTheme: ResolvedTheme;
  onFindLyrics?: (query: string) => void;
}

export function SpotifyNyePlayer({ resolvedTheme, onFindLyrics }: SpotifyNyePlayerProps) {
  const [category, setCategory] = useState<TrackCategory>('all');
  const [selectedId, setSelectedId] = useState<string>(NYE_TRACKS[0].id);
  const [customEmbed, setCustomEmbed] = useState<CustomEmbed | null>(null);
  const [linkInput, setLinkInput] = useState('');
  const [linkError, setLinkError] = useState<string | null>(null);

  const visibleTracks = useMemo(() => {
    if (category === 'all') return NYE_TRACKS;
    return NYE_TRACKS.filter((t) => t.category === category);
  }, [category]);

  const activeTrackIndex = NYE_TRACKS.findIndex((t) => t.id === selectedId);
  const activeTrack = NYE_TRACKS[activeTrackIndex >= 0 ? activeTrackIndex : 0];

  const embedKind: EmbedKind = customEmbed?.kind ?? 'track';
  const embedId = customEmbed?.id ?? activeTrack.id;
  const themeQuery = resolvedTheme === 'dark' ? '&theme=0' : '';
  const embedSrc = `https://open.spotify.com/embed/${embedKind}/${embedId}?utm_source=generator${themeQuery}`;
  const openUrl = customEmbed?.sourceUrl ?? `https://open.spotify.com/track/${activeTrack.id}`;
  const isPlaylistOrAlbum = embedKind === 'playlist' || embedKind === 'album';

  const handleSelectTrack = (id: string) => {
    setCustomEmbed(null);
    setSelectedId(id);
  };

  const handleStep = (direction: -1 | 1) => {
    const pool = visibleTracks.length > 0 ? visibleTracks : NYE_TRACKS;
    const curIdx = pool.findIndex((t) => t.id === selectedId);
    const nextIdx = curIdx < 0 ? 0 : (curIdx + direction + pool.length) % pool.length;
    handleSelectTrack(pool[nextIdx].id);
  };

  const handleLoadCustomLink = (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = parseSpotifyUrl(linkInput);
    if (!parsed) {
      setLinkError('Paste a valid open.spotify.com track, playlist, or album link.');
      return;
    }
    setLinkError(null);
    setCustomEmbed(parsed);
  };

  return (
    <section id="nye-spotify" className="scroll-mt-24 px-4 pb-20 pt-2 sm:px-6 sm:pb-24">
      <div className="mx-auto max-w-6xl">
        <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="section-kicker inline-flex items-center gap-1.5">
              <Headphones className="h-3.5 w-3.5 text-[var(--md-success)]" />
              Spotify Preview · New Year&apos;s Picks
            </p>
            <h2 className="font-display mt-1 text-2xl font-bold tracking-tight text-[var(--md-text)] sm:text-3xl">
              Top New Year&apos;s songs to vibe &amp; preview
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {onFindLyrics && !customEmbed && (
              <button
                type="button"
                onClick={() => onFindLyrics(`${activeTrack.artist} ${activeTrack.title}`)}
                className="md-btn md-btn-secondary h-9 px-3.5 text-xs"
              >
                <AlignLeft className="h-3.5 w-3.5 text-[var(--md-accent)]" />
                <span>Load Lyrics &amp; Timings</span>
              </button>
            )}
            <a
              href={openUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="md-btn md-btn-secondary h-9 px-3.5 text-xs"
            >
              <span>Open in Spotify</span>
              <ExternalLink className="h-3.5 w-3.5 text-[var(--md-success)]" />
            </a>
          </div>
        </div>

        <div className="md-panel p-5 sm:p-6">
          {/* Category tabs + Prev/Next */}
          <div className="mb-5 flex flex-wrap items-center justify-between gap-3 border-b border-[var(--md-border-subtle)] pb-4">
            <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="Song categories">
              {CATEGORIES.map((cat) => {
                const active = category === cat.id;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setCategory(cat.id)}
                    className={`rounded-[7px] border px-3 py-1.5 text-xs font-medium transition-colors ${
                      active
                        ? 'border-[var(--md-success-border)] bg-[var(--md-success-soft)] text-[var(--md-success)]'
                        : 'border-[var(--md-border)] bg-transparent text-[var(--md-text-secondary)] hover:bg-[var(--md-hover-surface)] hover:text-[var(--md-text)]'
                    }`}
                  >
                    {cat.label}
                  </button>
                );
              })}
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => handleStep(-1)}
                className="md-btn md-btn-secondary h-8 w-8 px-0"
                aria-label="Previous New Year song"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => handleStep(1)}
                className="md-btn md-btn-secondary h-8 w-8 px-0"
                aria-label="Next New Year song"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-5 lg:grid-cols-[1.05fr_1fr]">
            {/* Official Spotify Embed */}
            <div className="flex flex-col gap-3">
              <div className="overflow-hidden rounded-[10px] border border-[var(--md-border)] bg-[var(--md-surface-well)]">
                <iframe
                  key={`${embedKind}:${embedId}:${resolvedTheme}`}
                  title={
                    customEmbed
                      ? `Spotify ${embedKind} player`
                      : `Spotify player: ${activeTrack.title} by ${activeTrack.artist}`
                  }
                  src={embedSrc}
                  width="100%"
                  height={isPlaylistOrAlbum ? 352 : 152}
                  allow="autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture"
                  loading="lazy"
                  referrerPolicy="strict-origin-when-cross-origin"
                  className="block w-full border-0"
                />
              </div>

              {/* Paste custom Spotify link */}
              <form onSubmit={handleLoadCustomLink} className="space-y-1.5">
                <div className="flex items-center gap-2">
                  <div className="relative flex-1">
                    <Link2 className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--md-text-muted)]" />
                    <input
                      type="url"
                      value={linkInput}
                      onChange={(e) => {
                        setLinkInput(e.target.value);
                        if (linkError) setLinkError(null);
                      }}
                      placeholder="Paste any Spotify track, album, or playlist link..."
                      aria-label="Spotify track, album, or playlist link"
                      className="w-full rounded-[8px] border border-[var(--md-border)] bg-[var(--md-surface-well)] py-2 pl-9 pr-3 text-xs text-[var(--md-text)] placeholder-[var(--md-text-muted)] outline-none transition-colors focus:border-[var(--md-accent)]"
                    />
                  </div>
                  <button type="submit" className="md-btn md-btn-secondary h-9 shrink-0 px-3.5 text-xs">
                    Load
                  </button>
                </div>
                {linkError && (
                  <p role="alert" className="text-[11px] text-[var(--md-error)]">
                    {linkError}
                  </p>
                )}
              </form>

              {/* Honest integration note */}
              <div className="md-well flex items-start gap-2.5 p-3.5 text-[11px] leading-relaxed text-[var(--md-text-secondary)]">
                <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--md-accent)]" />
                <p>
                  Official Spotify embed plays{' '}
                  <strong className="font-semibold text-[var(--md-text)]">30-second previews</strong>{' '}
                  (or full tracks when signed into Spotify Premium in this browser). Spotify audio stays
                  inside Spotify&apos;s sandboxed player—upload a local audio file in{' '}
                  <a
                    href="#step-upload"
                    className="font-semibold text-[var(--md-accent)] hover:underline"
                  >
                    Step 01
                  </a>{' '}
                  for FFT drop detection, hardware-clock scheduling, and bass-reactive fireworks.
                </p>
              </div>
            </div>

            {/* Curated NYE Track List */}
            <div className="max-h-[360px] space-y-1.5 overflow-y-auto pr-1">
              {visibleTracks.map((track, idx) => {
                const isSelected = !customEmbed && track.id === activeTrack.id;
                return (
                  <button
                    key={track.id}
                    type="button"
                    onClick={() => handleSelectTrack(track.id)}
                    aria-pressed={isSelected}
                    className={`group flex w-full items-center gap-3 rounded-[8px] border px-3.5 py-2.5 text-left transition-colors ${
                      isSelected
                        ? 'border-[var(--md-success-border)] bg-[var(--md-success-soft)] text-[var(--md-text)]'
                        : 'border-[var(--md-border-subtle)] bg-[var(--md-surface-well)] text-[var(--md-text-secondary)] hover:border-[var(--md-border-strong)] hover:text-[var(--md-text)]'
                    }`}
                  >
                    <span
                      className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-[6px] font-mono-tabular text-[11px] font-semibold ${
                        isSelected
                          ? 'bg-[var(--md-success)] text-white dark:text-[#050806]'
                          : 'bg-[var(--md-hover-surface)] text-[var(--md-text-muted)] group-hover:text-[var(--md-text)]'
                      }`}
                    >
                      {isSelected ? (
                        <Play className="h-3.5 w-3.5 fill-current" />
                      ) : (
                        String(idx + 1).padStart(2, '0')
                      )}
                    </span>

                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold text-[var(--md-text)]">
                        {track.title}
                      </p>
                      <p className="truncate text-[11px] text-[var(--md-text-muted)]">
                        {track.artist} · {track.vibe}
                      </p>
                    </div>

                    <Music2
                      className={`h-3.5 w-3.5 shrink-0 ${
                        isSelected ? 'text-[var(--md-success)]' : 'text-[var(--md-text-muted)] opacity-60'
                      }`}
                    />
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
