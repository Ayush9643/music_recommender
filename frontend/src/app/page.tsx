"use client";

// ✅ FIX: On logout, React Query cache is cleared AND player is reset —
//         so the next user never sees the previous user's recommendations or playback.
// ✅ FIX: useRecommendations query key now includes the auth token so each
//         user gets their own cached recommendations, not a shared pool.
// ✅ FIX: Keyboard shortcuts 1/2/3 for mode switching

import { useState, useEffect, useCallback } from "react";
import { useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { Library, LogOut, Settings2 } from "lucide-react";
import Link from "next/link";
import { ModeSelector } from "@/components/modes/ModeSelector";
import { RecommendationFeed } from "@/components/modes/RecommendationFeed";
import { QueryInput } from "@/components/modes/genai/QueryInput";
import { ComparisonDashboard } from "@/components/modes/hybrid/ComparisonDashboard";
import { SongInfoModal } from "@/components/ui/SongInfoModal";
import { PlaylistModal } from "@/components/ui/PlaylistModal";
import { useRecommendations } from "@/lib/hooks/useRecommendations";
import { useOnboardingStatus } from "@/lib/hooks/useOnboarding";
import { usePlayer } from "@/components/ui/PlayerContext";
import type { RecommendationMode, RecommendedSong } from "@/types";

export default function HomePage() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const [mode,        setMode]        = useState<RecommendationMode>("analytics");
  const [queryText,   setQueryText]   = useState("");
  const [showCompare, setShowCompare] = useState(false);
  const [infoSong,    setInfoSong]    = useState<RecommendedSong | null>(null);
  const [plSong,      setPlSong]      = useState<RecommendedSong | null>(null);
  const [mounted,     setMounted]     = useState(false);

  const { data: onboardingStatus, isLoading: onboardingLoading } = useOnboardingStatus();
  const { data, isLoading, error, refetch } = useRecommendations(mode, queryText);
  const { playSong, resetPlayer } = usePlayer();

  useEffect(() => { setMounted(true); }, []);

  useEffect(() => {
    if (onboardingStatus?.needs_onboarding) {
      router.push("/onboarding");
    }
  }, [onboardingStatus?.needs_onboarding, router]);

  const handleKeyDown = useCallback((e: KeyboardEvent) => {
    if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
    if (e.key === "1") { setMode("analytics"); setQueryText(""); }
    if (e.key === "2") { setMode("genai");     setQueryText(""); }
    if (e.key === "3") { setMode("hybrid");    setQueryText(""); }
  }, []);

  useEffect(() => {
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [handleKeyDown]);

  const handlePlay = (song: RecommendedSong) => {
    playSong(song, mode, data?.recommendations);
  };

  // ✅ FIX: Logout clears React Query cache + resets player state
  const handleLogout = () => {
    resetPlayer();
    queryClient.clear();
    if (typeof window !== "undefined") {
      localStorage.removeItem("access_token");
    }
    router.push("/login");
  };

  if (onboardingLoading) {
    return (
      <div className="min-h-screen bg-surface flex items-center justify-center">
        <div className="text-center space-y-4">
          <div className="relative w-16 h-16 mx-auto">
            <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-analytics-500 via-genai-500 to-hybrid-500 flex items-center justify-center text-3xl shadow-glow-analytics">
              🎵
            </div>
            <div className="absolute inset-0 rounded-2xl bg-gradient-to-br from-analytics-500 via-genai-500 to-hybrid-500 animate-ping opacity-20" />
          </div>
          <div className="space-y-1.5">
            <p className="text-sm font-medium text-white/70">Music Recommender</p>
            <div className="flex gap-1.5 justify-center">
              {[0, 1, 2].map(i => (
                <div key={i} className="w-1.5 h-1.5 rounded-full bg-white/30 animate-pulse" style={{ animationDelay: `${i * 0.15}s` }} />
              ))}
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div
      className="min-h-screen bg-surface flex flex-col"
      style={{ opacity: mounted ? 1 : 0, transition: "opacity 0.3s ease" }}
    >
      {/* Header */}
      <header
        className="sticky top-0 z-20 border-b px-4 sm:px-6 py-3.5 flex items-center justify-between"
        style={{ background: "rgba(10,10,15,0.9)", borderColor: "rgba(255,255,255,0.06)", backdropFilter: "blur(16px)" }}
      >
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-analytics-500 via-genai-500 to-hybrid-500 flex items-center justify-center text-sm flex-shrink-0 shadow-glow-analytics">
            🎵
          </div>
          <div>
            <h1 className="text-sm font-semibold leading-none">Music Recommender</h1>
            <p className="text-xs text-white/30 leading-none mt-0.5 hidden sm:block">Multi-Mode AI System</p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 sm:gap-2">
          <Link
            href="/library"
            className="flex items-center gap-1.5 text-xs px-3 py-1.5 rounded-lg transition-all focus-ring"
            style={{ border: "1px solid rgba(255,255,255,0.1)", color: "rgba(255,255,255,0.6)" }}
            onMouseEnter={e => (e.currentTarget.style.borderColor = "rgba(255,255,255,0.25)")}
            onMouseLeave={e => (e.currentTarget.style.borderColor = "rgba(255,255,255,0.1)")}
          >
            <Library className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Library</span>
          </Link>

          <button
            onClick={() => setShowCompare(!showCompare)}
            className="flex items-center gap-1.5 text-xs px-3 py-1.5 rounded-lg transition-all focus-ring"
            style={{
              border:     showCompare ? "1px solid rgba(255,255,255,0.2)" : "1px solid rgba(255,255,255,0.1)",
              background: showCompare ? "rgba(255,255,255,0.06)" : "transparent",
              color:      showCompare ? "white" : "rgba(255,255,255,0.6)",
            }}
          >
            <Settings2 className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">{showCompare ? "Hide Compare" : "Compare Modes"}</span>
          </button>

          <button
            onClick={handleLogout}
            className="p-1.5 rounded-lg transition-colors focus-ring text-white/30 hover:text-white/70"
            title="Log out"
          >
            <LogOut className="w-3.5 h-3.5" />
          </button>
        </div>
      </header>

      {/* Main content */}
      <div className="flex-1 max-w-3xl mx-auto w-full px-4 py-5 space-y-4 pb-32">
        <div className="fade-in-up" style={{ animationDelay: "0.05s" }}>
          <ModeSelector
            current={mode}
            onChange={(m) => { setMode(m); setQueryText(""); }}
          />
        </div>

        {(mode === "genai" || mode === "hybrid") && (
          <div className="fade-in-up" style={{ animationDelay: "0.1s" }}>
            <QueryInput
              value={queryText}
              onChange={setQueryText}
              onSearch={() => refetch()}
              mode={mode}
            />
          </div>
        )}

        {showCompare && (
          <div className="fade-in-up" style={{ animationDelay: "0.1s" }}>
            <ComparisonDashboard queryText={queryText} />
          </div>
        )}

        {!showCompare && (
          <div className="fade-in-up" style={{ animationDelay: "0.15s" }}>
            <RecommendationFeed
              mode={mode}
              data={data}
              isLoading={isLoading}
              error={error}
              onPlay={handlePlay}
              onInfoClick={setInfoSong}
              onAddToPlaylist={setPlSong}
            />
          </div>
        )}
      </div>

      <SongInfoModal song={infoSong} onClose={() => setInfoSong(null)} />
      <PlaylistModal song={plSong}   onClose={() => setPlSong(null)} />
    </div>
  );
}
