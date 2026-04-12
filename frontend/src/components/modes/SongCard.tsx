"use client";

// ✅ Fix: replaced invalid `bg-white/8` with `bg-white/[8%]` (not a Tailwind step)
// ✅ Fix: equalizer bars now use proper CSS keyframe animations (eq-bar-1/2/3)
//         instead of animate-pulse which just fades in/out
// ✅ Fix: artist link uses Next.js router instead of window.location.href (avoids full reload)
// 🎨 Enhancement: cover art fallback uses gradient placeholder
// 🎨 Enhancement: context menu animates in, has proper close-on-outside-click
// ⚡ Optimization: lazy image loading preserved; added decoding="async"

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Play, Heart, Music, Youtube, Plus, MoreHorizontal, ListPlus, Info } from "lucide-react";
import { clsx } from "clsx";
import type { RecommendedSong, RecommendationMode } from "@/types";
import { MODE_META } from "@/types";
import { usePlayer } from "@/components/ui/PlayerContext";

interface SongCardProps {
  song:             RecommendedSong;
  rank:             number;
  mode:             RecommendationMode;
  allSongs?:        RecommendedSong[];
  onPlay?:          () => void;
  onInfoClick?:     (song: RecommendedSong) => void;
  onAddToPlaylist?: (song: RecommendedSong) => void;
}

// 🎨 Enhancement: deterministic gradient per song_id for cover fallbacks
const COVER_GRADIENTS = [
  "from-analytics-700 to-analytics-500",
  "from-genai-700 to-genai-500",
  "from-hybrid-700 to-hybrid-500",
  "from-blue-800 to-cyan-600",
  "from-rose-800 to-pink-600",
  "from-amber-700 to-yellow-500",
];

export function SongCard({
  song,
  rank,
  mode,
  allSongs,
  onPlay,
  onInfoClick,
  onAddToPlaylist,
}: SongCardProps) {
  const router = useRouter();
  const { playSong, addToQueue, toggleLike, isLiked, currentSong, isPlaying } = usePlayer();
  const [showMenu,     setShowMenu]     = useState(false);
  const [addedToQueue, setAddedToQueue] = useState(false);
  const meta = MODE_META[mode];

  const isCurrentSong = currentSong?.song_id === song.song_id;
  const liked         = isLiked(song.song_id);
  const showTagline   = (mode === "genai" || mode === "hybrid") && song.explanation;
  // ✅ Fix: valid Tailwind — deterministic fallback gradient
  const gradientIdx   = song.song_id % COVER_GRADIENTS.length;

  const handlePlay = () => {
    playSong(song, mode, allSongs);
    onPlay?.();
  };

  const handleAddToQueue = () => {
    addToQueue(song, mode);
    setAddedToQueue(true);
    setTimeout(() => setAddedToQueue(false), 2000);
    setShowMenu(false);
  };

  // ✅ Fix: use router.push instead of window.location.href
  const handleArtistClick = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (song.artist_id) router.push(`/artists/${song.artist_id}`);
  };

  return (
    <div
      className={clsx(
        "group relative flex flex-col px-3 py-2.5 rounded-xl transition-all duration-150",
        isCurrentSong
          // ✅ Fix: bg-white/[8%] is the correct way to use non-standard opacity steps
          ? "bg-white/[8%] border border-white/10"
          : "hover:bg-white/[4%] border border-transparent hover:border-white/[5%]"
      )}
    >
      {/* Main row */}
      <div className="flex items-center gap-3">

        {/* Rank / equalizer playing indicator */}
        <div className="w-5 text-center flex-shrink-0">
          {isCurrentSong && isPlaying ? (
            // ✅ Fix: proper equalizer animation using CSS keyframes instead of animate-pulse
            <div className="flex gap-px items-end h-3 justify-center">
              <div className="w-0.5 rounded-full eq-bar-1"
                   style={{ background: `var(--${mode === "analytics" ? "analytics" : mode === "genai" ? "genai" : "hybrid"})` }} />
              <div className="w-0.5 rounded-full eq-bar-2"
                   style={{ background: `var(--${mode === "analytics" ? "analytics" : mode === "genai" ? "genai" : "hybrid"})` }} />
              <div className="w-0.5 rounded-full eq-bar-3"
                   style={{ background: `var(--${mode === "analytics" ? "analytics" : mode === "genai" ? "genai" : "hybrid"})` }} />
            </div>
          ) : (
            <span className="text-xs text-white/20">{rank}</span>
          )}
        </div>

        {/* Cover art */}
        <div
          className="w-10 h-10 rounded-lg flex-shrink-0 overflow-hidden relative cursor-pointer"
          onClick={handlePlay}
        >
          {song.cover_url ? (
            <img
              src={song.cover_url}
              alt={song.title}
              className="w-full h-full object-cover"
              loading="lazy"
              decoding="async"
            />
          ) : (
            // 🎨 Enhancement: gradient placeholder instead of flat grey
            <div className={clsx(
              "w-full h-full flex items-center justify-center bg-gradient-to-br",
              COVER_GRADIENTS[gradientIdx]
            )}>
              <Music className="w-4 h-4 text-white/40" />
            </div>
          )}
          {/* Play overlay on hover */}
          <div className="absolute inset-0 bg-black/50 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
            <Play className="w-4 h-4 text-white fill-white" />
          </div>
          {/* Currently playing highlight ring */}
          {isCurrentSong && (
            <div className="absolute inset-0 rounded-lg ring-1 ring-inset"
                 style={{ ringColor: `var(--${mode})` }} />
          )}
        </div>

        {/* Song info */}
        <div className="flex-1 min-w-0 cursor-pointer" onClick={handlePlay}>
          <p
            className={clsx(
              "text-sm font-medium truncate transition-colors",
              isCurrentSong ? meta.color : "text-white"
            )}
          >
            {song.title}
          </p>
          <p
            className={clsx(
              "text-xs truncate transition-colors",
              song.artist_id ? "hover:text-white/70 cursor-pointer" : "cursor-default"
            )}
            style={{ color: "rgba(255,255,255,0.4)" }}
            onClick={handleArtistClick}
          >
            {song.artist}
          </p>
        </div>

        {/* Genre tag */}
        {song.genre && (
          <span
            className="hidden sm:block text-xs px-2 py-0.5 rounded-full flex-shrink-0"
            style={{ background: "rgba(255,255,255,0.05)", color: "rgba(255,255,255,0.28)" }}
          >
            {song.genre}
          </span>
        )}

        {/* Score */}
        <div className="hidden sm:block w-10 text-right flex-shrink-0">
          <span className="text-xs font-mono" style={{ color: "rgba(255,255,255,0.22)" }}>
            {(song.score * 100).toFixed(0)}%
          </span>
        </div>

        {/* Action buttons */}
        <div
          className={clsx(
            "flex items-center gap-0.5 flex-shrink-0 transition-opacity",
            isCurrentSong ? "opacity-100" : "opacity-0 group-hover:opacity-100"
          )}
        >
          {onInfoClick && (
            <button
              onClick={(e) => { e.stopPropagation(); onInfoClick(song); }}
              className="p-1.5 rounded-lg transition-colors text-white/25 hover:text-white/60 focus-ring"
              title="Song info"
              aria-label="View song info"
            >
              <Info className="w-3.5 h-3.5" />
            </button>
          )}

          <button
            onClick={(e) => { e.stopPropagation(); toggleLike(song.song_id); }}
            className={clsx(
              "p-1.5 rounded-lg transition-all focus-ring",
              liked
                ? "text-red-400 scale-110"
                : "text-white/25 hover:text-white/60 hover:scale-110"
            )}
            title={liked ? "Unlike" : "Like"}
            aria-label={liked ? "Unlike song" : "Like song"}
            aria-pressed={liked}
          >
            <Heart className="w-3.5 h-3.5" fill={liked ? "currentColor" : "none"} />
          </button>

          <button
            onClick={(e) => { e.stopPropagation(); handleAddToQueue(); }}
            className={clsx(
              "p-1.5 rounded-lg transition-colors focus-ring",
              addedToQueue ? "text-green-400" : "text-white/25 hover:text-white/60"
            )}
            title="Add to queue"
            aria-label="Add to queue"
          >
            <ListPlus className="w-3.5 h-3.5" />
          </button>

          {/* More menu */}
          <div className="relative">
            <button
              onClick={(e) => { e.stopPropagation(); setShowMenu((m) => !m); }}
              className="p-1.5 rounded-lg transition-colors text-white/25 hover:text-white/60 focus-ring"
              aria-label="More options"
              aria-expanded={showMenu}
            >
              <MoreHorizontal className="w-3.5 h-3.5" />
            </button>

            {showMenu && (
              <>
                <div className="fixed inset-0 z-40" onClick={() => setShowMenu(false)} />
                {/* 🎨 Enhancement: context menu with fade-in animation */}
                <div
                  className="absolute right-0 bottom-8 z-50 w-48 rounded-xl overflow-hidden py-1 fade-in-up"
                  style={{
                    background: "#1c1c24",
                    border:     "1px solid rgba(255,255,255,0.1)",
                    boxShadow:  "0 12px 40px rgba(0,0,0,0.6)",
                  }}
                >
                  <ContextMenuItem icon={<Play className="w-3.5 h-3.5" />} onClick={handlePlay}>
                    Play now
                  </ContextMenuItem>
                  <ContextMenuItem icon={<Plus className="w-3.5 h-3.5" />} onClick={handleAddToQueue}>
                    Add to queue
                  </ContextMenuItem>
                  {onAddToPlaylist && (
                    <ContextMenuItem
                      icon={<ListPlus className="w-3.5 h-3.5" />}
                      onClick={() => { onAddToPlaylist(song); setShowMenu(false); }}
                    >
                      Add to playlist
                    </ContextMenuItem>
                  )}
                  {onInfoClick && (
                    <ContextMenuItem
                      icon={<Info className="w-3.5 h-3.5" />}
                      onClick={() => { onInfoClick(song); setShowMenu(false); }}
                    >
                      Song info
                    </ContextMenuItem>
                  )}
                  <ContextMenuItem
                    icon={<Youtube className="w-3.5 h-3.5 text-red-400" />}
                    onClick={() => {
                      window.open(
                        `https://www.youtube.com/results?search_query=${encodeURIComponent(`${song.title} ${song.artist}`)}`,
                        "_blank",
                      );
                      setShowMenu(false);
                    }}
                  >
                    Open on YouTube
                  </ContextMenuItem>

                  <div style={{ borderTop: "1px solid rgba(255,255,255,0.06)", margin: "4px 0" }} />

                  <ContextMenuItem
                    icon={<Heart className="w-3.5 h-3.5" fill={liked ? "currentColor" : "none"} />}
                    onClick={() => { toggleLike(song.song_id); setShowMenu(false); }}
                    style={{ color: liked ? "rgb(248,113,113)" : "white" }}
                  >
                    {liked ? "Unlike" : "Like"}
                  </ContextMenuItem>
                </div>
              </>
            )}
          </div>
        </div>
      </div>

      {/* AI Explanation tagline */}
      {showTagline && (
        <div className="ml-8 mt-1.5 flex items-start gap-1.5">
          <span
            className="text-xs px-1.5 py-0.5 rounded flex-shrink-0 font-medium"
            style={{
              background: mode === "genai"
                ? "rgba(139,92,246,0.15)"
                : "rgba(16,185,129,0.12)",
              color: mode === "genai"
                ? "rgba(192,132,252,0.9)"
                : "rgba(52,211,153,0.9)",
            }}
          >
            {mode === "genai" ? "AI" : "Hybrid"}
          </span>
          <p className="text-xs leading-relaxed" style={{ color: "rgba(255,255,255,0.38)" }}>
            {song.explanation}
          </p>
        </div>
      )}
    </div>
  );
}

// 🎨 Enhancement: extracted reusable context menu item component
function ContextMenuItem({
  icon,
  onClick,
  children,
  style,
}: {
  icon:     React.ReactNode;
  onClick:  () => void;
  children: React.ReactNode;
  style?:   React.CSSProperties;
}) {
  return (
    <button
      onClick={onClick}
      className="w-full flex items-center gap-2.5 px-3 py-2 text-xs text-white hover:bg-white/[6%] transition-colors text-left"
      style={style}
    >
      {icon}
      {children}
    </button>
  );
}
