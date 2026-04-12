"use client";

import { useQuery } from "@tanstack/react-query";
import {
  ArrowLeft, Heart, ListMusic, Music, Play,
  Loader2, ChevronRight, Clock,
} from "lucide-react";
import Link from "next/link";
import { usePlayer } from "@/components/ui/PlayerContext";
import { libraryApi } from "@/lib/api";
import type { RecommendedSong } from "@/types";

interface LikedSong {
  song_id:   number;
  title:     string;
  artist:    string;
  artist_id: number;
  album?:    string;
  genre?:    string;
  tempo?:    number;
  energy?:   number;
  played_at: string;
}

export default function LibraryPage() {
  const { playSong } = usePlayer();

  const { data: liked = [], isLoading } = useQuery<LikedSong[]>({
    queryKey: ["library", "liked"],
    queryFn:  async () => {
      const res = await libraryApi.getLikedSongs();
      const d = res.data;
      return Array.isArray(d) ? d : (d.songs ?? d.items ?? []);
    },
  });

  const handlePlay = (song: LikedSong, index: number) => {
    const rest = [...liked];
    rest.splice(index, 1);
    const toSong = (s: LikedSong): RecommendedSong => ({
      song_id:     s.song_id,
      title:       s.title,
      artist:      s.artist,
      artist_id:   s.artist_id,
      genre:       s.genre,
      score:       1,
      explanation: "From your liked songs",
    });
    playSong(toSong(song), "analytics", rest.map(toSong));
  };

  return (
    <div className="min-h-screen pb-32" style={{ background: "#0a0a0f" }}>
      {/* Header */}
      <header
        className="sticky top-0 z-10 px-4 sm:px-6 py-4 flex items-center gap-3"
        style={{
          background:     "rgba(10,10,15,0.92)",
          backdropFilter: "blur(16px)",
          borderBottom:   "1px solid rgba(255,255,255,0.06)",
        }}
      >
        <Link
          href="/"
          className="p-1.5 rounded-lg text-white/35 hover:text-white/80 transition-colors"
          aria-label="Back to home"
        >
          <ArrowLeft className="w-4 h-4" />
        </Link>
        <h1 className="text-base font-semibold text-white flex-1">Library</h1>
      </header>

      <div className="max-w-3xl mx-auto px-4 sm:px-6 pt-6 space-y-6">

        {/* Playlists shortcut */}
        <Link
          href="/library/playlists"
          className="flex items-center gap-3 px-4 py-3.5 rounded-2xl transition-colors hover:bg-white/[5%]"
          style={{
            background: "rgba(255,255,255,0.03)",
            border:     "1px solid rgba(255,255,255,0.07)",
          }}
        >
          <div
            className="w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0"
            style={{ background: "rgba(139,92,246,0.15)" }}
          >
            <ListMusic className="w-5 h-5" style={{ color: "rgba(167,139,250,0.8)" }} />
          </div>
          <div className="flex-1 min-w-0">
            <p className="text-sm font-medium text-white">Playlists</p>
            <p className="text-xs text-white/35 mt-0.5">Your saved playlists</p>
          </div>
          <ChevronRight className="w-4 h-4 text-white/20 flex-shrink-0" />
        </Link>

        {/* Liked Songs */}
        <div>
          <div className="flex items-center gap-2 mb-3 px-1">
            <Heart className="w-4 h-4" style={{ color: "rgba(248,113,113,0.8)" }} />
            <h2 className="text-sm font-semibold text-white">Liked Songs</h2>
            {liked.length > 0 && (
              <span className="text-xs text-white/30 ml-auto">{liked.length} songs</span>
            )}
          </div>

          {isLoading ? (
            <div className="flex justify-center py-12">
              <Loader2 className="w-5 h-5 text-white/20 animate-spin" />
            </div>
          ) : liked.length === 0 ? (
            <div className="text-center py-16">
              <div className="w-14 h-14 rounded-2xl bg-white/[4%] flex items-center justify-center mx-auto mb-4">
                <Heart className="w-6 h-6 text-white/10" />
              </div>
              <p className="text-sm font-medium text-white/40">No liked songs yet</p>
              <p className="text-xs text-white/22 mt-1.5 max-w-xs mx-auto leading-relaxed">
                Like songs from recommendations to see them here
              </p>
            </div>
          ) : (
            <div
              className="rounded-2xl overflow-hidden"
              style={{
                background: "rgba(255,255,255,0.03)",
                border:     "1px solid rgba(255,255,255,0.06)",
              }}
            >
              {liked.map((song, i) => (
                <div
                  key={song.song_id}
                  className="flex items-center gap-3 px-4 py-2.5 hover:bg-white/[4%] transition-colors group cursor-pointer"
                  style={{ borderTop: i > 0 ? "1px solid rgba(255,255,255,0.04)" : "none" }}
                  onClick={() => handlePlay(song, i)}
                >
                  {/* Track number / play icon */}
                  <span className="w-5 text-xs text-center flex-shrink-0 text-white/20 font-mono group-hover:hidden">
                    {i + 1}
                  </span>
                  <Play className="w-4 h-4 text-white/50 hidden group-hover:block flex-shrink-0" fill="currentColor" />

                  {/* Art placeholder */}
                  <div
                    className="w-9 h-9 rounded-lg flex-shrink-0 flex items-center justify-center"
                    style={{ background: "rgba(255,255,255,0.06)" }}
                  >
                    <Music className="w-4 h-4 text-white/20" />
                  </div>

                  {/* Info */}
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium text-white truncate">{song.title}</p>
                    <p className="text-xs truncate text-white/38">{song.artist}</p>
                  </div>

                  {/* Genre pill */}
                  {song.genre && (
                    <span
                      className="hidden sm:block text-xs px-2 py-0.5 rounded-full flex-shrink-0"
                      style={{ background: "rgba(255,255,255,0.05)", color: "rgba(255,255,255,0.28)" }}
                    >
                      {song.genre}
                    </span>
                  )}

                  {/* Liked at */}
                  <div className="hidden sm:flex items-center gap-1 text-white/20 flex-shrink-0">
                    <Clock className="w-3 h-3" />
                    <span className="text-xs">
                      {new Date(song.played_at).toLocaleDateString(undefined, { month: "short", day: "numeric" })}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
