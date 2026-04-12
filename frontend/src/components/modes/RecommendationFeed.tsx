"use client";

// 🎨 Enhancement: skeleton loading state instead of plain spinner
// 🎨 Enhancement: better empty state with illustration
// 🎨 Enhancement: staggered fade-in for song cards
// 🎨 Enhancement: improved error state with retry hint
// ⚡ Optimization: no logic changes

import {
  RecommendedSong,
  RecommendationMode,
  RecommendationResponse,
  MODE_META,
} from "@/types";
import { SongCard } from "./SongCard";
import { clsx } from "clsx";
import { Loader2, Music2, AlertTriangle, RefreshCw } from "lucide-react";

interface RecommendationFeedProps {
  mode:             RecommendationMode;
  data?:            RecommendationResponse;
  isLoading:        boolean;
  error?:           unknown;
  onPlay:           (song: RecommendedSong) => void;
  onInfoClick?:     (song: RecommendedSong) => void;
  onAddToPlaylist?: (song: RecommendedSong) => void;
}

// 🎨 Enhancement: skeleton row for loading state
function SongSkeleton({ delay = 0 }: { delay?: number }) {
  return (
    <div
      className="flex items-center gap-3 px-3 py-2.5 rounded-xl"
      style={{ animationDelay: `${delay}ms` }}
    >
      <div className="w-5 flex justify-center">
        <div className="skeleton w-3 h-3 rounded" />
      </div>
      <div className="skeleton w-10 h-10 rounded-lg flex-shrink-0" />
      <div className="flex-1 space-y-1.5 min-w-0">
        <div className="skeleton h-3 rounded w-3/5" />
        <div className="skeleton h-2.5 rounded w-2/5" />
      </div>
      <div className="hidden sm:block skeleton h-2.5 rounded w-10" />
    </div>
  );
}

const LOADING_MESSAGES: Record<RecommendationMode, string> = {
  analytics: "Running ML algorithms…",
  genai:     "Searching with embeddings…",
  hybrid:    "Running both pipelines in parallel…",
};

export function RecommendationFeed({
  mode,
  data,
  isLoading,
  error,
  onPlay,
  onInfoClick,
  onAddToPlaylist,
}: RecommendationFeedProps) {
  const meta = MODE_META[mode];

  // 🎨 Enhancement: skeleton loader with mode-colored spinner
  if (isLoading) {
    return (
      <div className="glass-card overflow-hidden">
        {/* Mode header */}
        <div className="flex items-center justify-between px-4 py-3 border-b border-white/[5%]">
          <div className="flex items-center gap-2">
            <Loader2 className={clsx("w-3.5 h-3.5 animate-spin", meta.color)} />
            <span className="text-xs text-white/40">{LOADING_MESSAGES[mode]}</span>
          </div>
          <span className={clsx("text-xs font-medium", meta.color)}>{meta.icon} {meta.label}</span>
        </div>
        {/* Skeleton rows */}
        <div className="py-2 space-y-0.5">
          {Array.from({ length: 8 }).map((_, i) => (
            <SongSkeleton key={i} delay={i * 40} />
          ))}
        </div>
      </div>
    );
  }

  // 🎨 Enhancement: richer error state
  if (error) {
    return (
      <div
        className="glass-card p-6"
        style={{ borderColor: "rgba(239,68,68,0.2)" }}
      >
        <div className="flex items-start gap-3">
          <div className="w-8 h-8 rounded-lg bg-red-500/10 flex items-center justify-center flex-shrink-0">
            <AlertTriangle className="w-4 h-4 text-red-400" />
          </div>
          <div className="flex-1">
            <p className="text-sm font-medium text-red-400">Failed to load recommendations</p>
            <p className="text-xs text-white/40 mt-1 leading-relaxed">
              {mode === "genai" || mode === "hybrid"
                ? "Check that the backend is running and the embedding model has loaded."
                : "Check that the backend API is running."}
            </p>
            <div className="flex items-center gap-1.5 mt-3 text-xs text-white/30">
              <RefreshCw className="w-3 h-3" />
              Try switching modes or refreshing the page
            </div>
          </div>
        </div>
      </div>
    );
  }

  // 🎨 Enhancement: illustrated empty state
  if (!data || !data.recommendations?.length) {
    return (
      <div className="glass-card p-10 text-center">
        <div className="w-14 h-14 rounded-2xl bg-white/[4%] flex items-center justify-center mx-auto mb-4">
          <Music2 className="w-6 h-6 text-white/20" />
        </div>
        <p className="text-sm font-medium text-white/50">No recommendations yet</p>
        <p className="text-xs text-white/25 mt-1.5 max-w-xs mx-auto leading-relaxed">
          {mode === "analytics"
            ? "Play some songs so the ML model can learn your taste."
            : mode === "genai"
            ? "Try typing a mood or genre in the search box above."
            : "Try both modes above — hybrid works best with some play history."}
        </p>
      </div>
    );
  }

  const { recommendations } = data;

  return (
    <div className="glass-card overflow-hidden">
      {/* Feed header */}
      <div
        className="flex items-center justify-between px-4 py-3"
        style={{ borderBottom: "1px solid rgba(255,255,255,0.05)" }}
      >
        <div className="flex items-center gap-2">
          <span className={clsx("text-sm font-semibold", meta.color)}>
            {meta.icon} {meta.label}
          </span>
          <span
            className="text-xs px-1.5 py-0.5 rounded-full"
            style={{ background: "rgba(255,255,255,0.06)", color: "rgba(255,255,255,0.35)" }}
          >
            {data.count}
          </span>
        </div>

        <div className="flex items-center gap-2 text-xs">
          {data.fallback_used && (
            <span
              className="flex items-center gap-1 px-2 py-0.5 rounded-full"
              style={{ background: "rgba(234,179,8,0.1)", color: "rgba(234,179,8,0.7)" }}
            >
              ⚠ {data.fallback_used}
            </span>
          )}
          <span
            className="font-mono"
            style={{ color: "rgba(255,255,255,0.25)" }}
          >
            {data.latency_ms}ms
          </span>
        </div>
      </div>

      {/* 🎨 Enhancement: staggered fade-in for each song card */}
      <div className="py-1.5 space-y-0.5 px-1.5">
        {recommendations.map((song, idx) => (
          <div
            key={song.song_id}
            className="fade-in-up"
            style={{ animationDelay: `${idx * 35}ms` }}
          >
            <SongCard
              song={song}
              rank={idx + 1}
              mode={mode}
              allSongs={recommendations}
              onPlay={() => onPlay(song)}
              onInfoClick={onInfoClick}
              onAddToPlaylist={onAddToPlaylist}
            />
          </div>
        ))}
      </div>
    </div>
  );
}
