"use client";

// ✅ FIX: Clear YouTube/iTunes source badge — replaces the tiny red dot
//         Now shows a pill badge "▶ YouTube" (red) or "▶ iTunes" (green) visible in both
//         mobile and desktop layouts, so users always know how audio is being played.
// ✅ FIX: Duration display — shows "–:––" with a pulse animation while loading
//         instead of "0:00", then updates as soon as duration arrives.
// ✅ FIX: Progress bar reinforced — wider hit area, always visible handle dot.

import { usePlayer } from "@/components/ui/PlayerContext";
import {
  Play, Pause, SkipBack, SkipForward, Volume2, VolumeX,
  ListMusic, Heart, Loader2, Music, Infinity,
} from "lucide-react";
import { clsx } from "clsx";
import { MODE_META } from "@/types";

function formatTime(s: number) {
  if (!s || isNaN(s) || s <= 0) return "0:00";
  const m   = Math.floor(s / 60);
  const sec = Math.floor(s % 60);
  return `${m}:${sec.toString().padStart(2, "0")}`;
}

function getPctFromEvent(
  e: React.MouseEvent<HTMLDivElement> | React.TouchEvent<HTMLDivElement>,
  el: HTMLDivElement
) {
  const rect = el.getBoundingClientRect();
  const clientX = "touches" in e
    ? e.touches[0]?.clientX ?? e.changedTouches[0]?.clientX
    : e.clientX;
  return Math.max(0, Math.min(100, ((clientX - rect.left) / rect.width) * 100));
}

// ── Source badge component ────────────────────────────────────────
function SourceBadge({ source }: { source: "youtube" | "itunes" | "loading" | "none" }) {
  if (source === "none") return null;
  if (source === "loading") {
    return (
      <span
        className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-xs font-medium animate-pulse"
        style={{ background: "rgba(255,255,255,0.07)", color: "rgba(255,255,255,0.3)", fontSize: 10 }}
      >
        <Loader2 className="w-2.5 h-2.5 animate-spin" /> Loading…
      </span>
    );
  }
  if (source === "youtube") {
    return (
      <span
        className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-xs font-semibold"
        style={{ background: "rgba(255,0,0,0.15)", color: "rgba(255,80,80,0.9)", fontSize: 10 }}
        title="Playing via YouTube"
      >
        ▶ YouTube
      </span>
    );
  }
  // itunes
  return (
    <span
      className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-xs font-semibold"
      style={{ background: "rgba(16,185,129,0.12)", color: "rgba(52,211,153,0.85)", fontSize: 10 }}
      title="Playing via iTunes preview (30s)"
    >
      ♫ iTunes Preview
    </span>
  );
}

export function PlayerBar() {
  const {
    currentSong, isPlaying, progress, duration, volume,
    isLoadingYT, showQueue, autoPlay, isLoadingNext,
    audioSource,
    togglePlay, next, prev, seek, setVolume,
    toggleQueue, toggleLike, isLiked, toggleAutoPlay,
  } = usePlayer();

  if (!currentSong) return null;

  const liked    = isLiked(currentSong.song_id);
  const modeMeta = MODE_META[currentSong.mode];

  const handleProgressInteraction = (
    e: React.MouseEvent<HTMLDivElement> | React.TouchEvent<HTMLDivElement>
  ) => {
    seek(getPctFromEvent(e, e.currentTarget as HTMLDivElement));
  };

  return (
    <div
      className="fixed bottom-0 left-0 right-0 z-40"
      style={{
        background:     "rgba(8,8,12,0.97)",
        borderTop:      "1px solid rgba(255,255,255,0.07)",
        backdropFilter: "blur(24px)",
      }}
    >
      {/* Mode accent line */}
      <div
        className="h-px w-full transition-all duration-500"
        style={{ background: `var(--${currentSong.mode})`, opacity: 0.5 }}
      />

      <div className="max-w-screen-xl mx-auto px-3 sm:px-4">

        {/* ── Mobile layout ─────────────────────────────────────── */}
        <div className="sm:hidden py-2 space-y-2">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-lg overflow-hidden flex-shrink-0 relative">
              {currentSong.cover_url ? (
                <img src={currentSong.cover_url} alt={currentSong.title} className="w-full h-full object-cover" />
              ) : (
                <div className="w-full h-full bg-white/5 flex items-center justify-center">
                  <Music className="w-4 h-4 text-white/20" />
                </div>
              )}
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-xs font-medium truncate text-white">{currentSong.title}</p>
              <div className="flex items-center gap-1.5 mt-0.5">
                <p className="text-xs truncate text-white/40">{currentSong.artist}</p>
                {/* ✅ FIX: source badge on mobile */}
                <SourceBadge source={audioSource} />
              </div>
            </div>
            <button
              onClick={() => toggleLike(currentSong.song_id)}
              className={clsx("p-1.5 flex-shrink-0 transition-all",
                liked ? "text-red-400 scale-110" : "text-white/25"
              )}
            >
              <Heart className="w-4 h-4" fill={liked ? "currentColor" : "none"} />
            </button>
          </div>

          <ProgressBar
            progress={progress}
            duration={duration}
            isLoadingDuration={audioSource === "loading"}
            onSeek={handleProgressInteraction}
            modeColor={`var(--${currentSong.mode})`}
          />

          <div className="flex items-center justify-center gap-5">
            <button onClick={prev} className="text-white/40 hover:text-white transition-colors">
              <SkipBack className="w-4 h-4" />
            </button>
            <PlayButton isPlaying={isPlaying} onClick={togglePlay} />
            <button onClick={next} className="text-white/40 hover:text-white transition-colors">
              <SkipForward className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* ── Desktop layout ─────────────────────────────────────── */}
        <div className="hidden sm:grid grid-cols-3 items-center gap-4 py-3">

          {/* Left — song info */}
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-11 h-11 rounded-lg overflow-hidden flex-shrink-0 relative">
              {currentSong.cover_url ? (
                <img src={currentSong.cover_url} alt={currentSong.title} className="w-full h-full object-cover" />
              ) : (
                <div className="w-full h-full bg-white/5 flex items-center justify-center">
                  <Music className="w-5 h-5 text-white/20" />
                </div>
              )}
              {isLoadingYT && (
                <div className="absolute inset-0 bg-black/60 flex items-center justify-center">
                  <Loader2 className="w-4 h-4 text-white animate-spin" />
                </div>
              )}
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-medium truncate text-white">{currentSong.title}</p>
              <div className="flex items-center gap-1.5 mt-0.5 flex-wrap">
                <p className="text-xs truncate text-white/45">{currentSong.artist}</p>
                {/* ✅ FIX: prominent source badge on desktop */}
                <SourceBadge source={audioSource} />
              </div>
            </div>
            <button
              onClick={() => toggleLike(currentSong.song_id)}
              className={clsx(
                "p-1.5 rounded-full flex-shrink-0 transition-all",
                liked ? "text-red-400 scale-110" : "text-white/25 hover:text-white/60"
              )}
              aria-label={liked ? "Unlike" : "Like"}
              aria-pressed={liked}
            >
              <Heart className="w-4 h-4" fill={liked ? "currentColor" : "none"} />
            </button>
          </div>

          {/* Center — controls + progress */}
          <div className="flex flex-col items-center gap-2">
            <div className="flex items-center gap-4">
              <button onClick={prev} className="text-white/35 hover:text-white transition-colors" aria-label="Previous">
                <SkipBack className="w-4 h-4" />
              </button>
              <PlayButton isPlaying={isPlaying} onClick={togglePlay} />
              <button onClick={next} className="text-white/35 hover:text-white transition-colors" aria-label="Next">
                <SkipForward className="w-4 h-4" />
              </button>
            </div>

            <ProgressBar
              progress={progress}
              duration={duration}
              isLoadingDuration={audioSource === "loading"}
              onSeek={handleProgressInteraction}
              modeColor={`var(--${currentSong.mode})`}
            />
          </div>

          {/* Right — volume + autoplay + queue */}
          <div className="flex items-center gap-2 justify-end">
            {(isLoadingYT || isLoadingNext) && (
              <span className="text-xs text-white/25 flex items-center gap-1">
                <Loader2 className="w-3 h-3 animate-spin" />
                <span className="hidden md:inline">{isLoadingNext ? "Finding next…" : "Loading…"}</span>
              </span>
            )}

            <button
              onClick={toggleAutoPlay}
              title={autoPlay ? "Autoplay on" : "Autoplay off"}
              className={clsx(
                "p-2 rounded-lg transition-all relative",
                autoPlay ? "text-green-400 bg-green-400/10" : "text-white/25 hover:text-white/60"
              )}
              aria-pressed={autoPlay}
            >
              <Infinity className="w-4 h-4" />
              {autoPlay && <span className="absolute -top-0.5 -right-0.5 w-1.5 h-1.5 rounded-full bg-green-400" />}
            </button>

            <div className="flex items-center gap-2">
              <button
                onClick={() => setVolume(volume > 0 ? 0 : 0.8)}
                className="text-white/35 hover:text-white transition-colors"
                aria-label={volume === 0 ? "Unmute" : "Mute"}
              >
                {volume === 0 ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
              </button>
              <input
                type="range" min={0} max={1} step={0.01} value={volume}
                onChange={(e) => setVolume(parseFloat(e.target.value))}
                className="w-20 hidden md:block"
                style={{ height: 4, accentColor: `var(--${currentSong.mode})` }}
                aria-label="Volume"
              />
            </div>

            <button
              onClick={toggleQueue}
              className={clsx(
                "p-2 rounded-lg transition-colors",
                showQueue ? "text-white bg-white/10" : "text-white/35 hover:text-white"
              )}
              title="Queue"
              aria-pressed={showQueue}
            >
              <ListMusic className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

// ── Sub-components ───────────────────────────────────────────────

function PlayButton({ isPlaying, onClick }: { isPlaying: boolean; onClick: () => void }) {
  return (
    <button
      onClick={onClick}
      className="w-9 h-9 rounded-full bg-white flex items-center justify-center text-black hover:scale-105 hover:bg-white/90 transition-all shadow-md"
      aria-label={isPlaying ? "Pause" : "Play"}
    >
      {isPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4 ml-0.5" />}
    </button>
  );
}

// ✅ FIX: ProgressBar shows "–:––" while loading, has larger click target
function ProgressBar({
  progress,
  duration,
  isLoadingDuration,
  onSeek,
  modeColor,
}: {
  progress:          number;
  duration:          number;
  isLoadingDuration: boolean;
  onSeek:            (e: React.MouseEvent<HTMLDivElement> | React.TouchEvent<HTMLDivElement>) => void;
  modeColor:         string;
}) {
  const currentTime = (progress / 100) * duration;

  const timeStr = (t: number, loading: boolean) => {
    if (loading && t <= 0) return (
      <span className="animate-pulse opacity-50">–:––</span>
    );
    return formatTime(t);
  };

  return (
    <div className="w-full flex items-center gap-2">
      <span className="text-xs w-8 text-right tabular-nums font-mono" style={{ color: "rgba(255,255,255,0.28)" }}>
        {timeStr(currentTime, isLoadingDuration)}
      </span>

      {/* ✅ FIX: taller hit area (h-4) wrapping the visible h-1 bar */}
      <div
        className="flex-1 h-4 flex items-center cursor-pointer group"
        onClick={onSeek}
        onTouchStart={onSeek}
        role="slider"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(progress)}
        aria-label="Playback position"
      >
        <div
          className="w-full h-1.5 rounded-full relative"
          style={{ background: "rgba(255,255,255,0.12)" }}
        >
          <div
            className="h-full rounded-full transition-none"
            style={{ width: `${progress}%`, background: modeColor, opacity: 0.9 }}
          />
          {/* ✅ FIX: handle always visible (not just on hover) when playing */}
          <div
            className="absolute top-1/2 -translate-y-1/2 w-3 h-3 rounded-full bg-white shadow-md transition-opacity"
            style={{
              left: `calc(${progress}% - 6px)`,
              opacity: progress > 0 ? 1 : 0,
            }}
          />
        </div>
      </div>

      <span className="text-xs w-8 tabular-nums font-mono" style={{ color: "rgba(255,255,255,0.28)" }}>
        {timeStr(duration, isLoadingDuration)}
      </span>
    </div>
  );
}
