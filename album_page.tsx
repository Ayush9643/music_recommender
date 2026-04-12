"use client";

import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { Music, ArrowLeft, Play, Clock, User } from "lucide-react";
import { libraryApi } from "@/lib/api";
import { usePlayer } from "@/components/ui/PlayerContext";
import type { RecommendedSong } from "@/types";
import Link from "next/link";

interface AlbumInfo {
  album_id:     number;
  title:        string;
  artist:       string;
  artist_id:    number;
  release_year?: number;
  song_count:   number;
  songs: {
    song_id:    number;
    title:      string;
    genre?:     string;
    duration_s?: number;
    tempo?:     number;
    play_count: number;
  }[];
}

function formatDuration(s?: number) {
  if (!s) return "—";
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

function totalDuration(songs: AlbumInfo["songs"]) {
  const total = songs.reduce((acc, s) => acc + (s.duration_s || 0), 0);
  if (!total) return "";
  const m = Math.floor(total / 60);
  return m >= 60 ? `${Math.floor(m / 60)} hr ${m % 60} min` : `${m} min`;
}

export default function AlbumPage() {
  const params = useParams();
  const router = useRouter();
  const { playSong } = usePlayer();

  const [album,   setAlbum]   = useState<AlbumInfo | null>(null);
  const [loading, setLoading] = useState(true);
  const [error,   setError]   = useState(false);

  useEffect(() => {
    const id = Number(params.id);
    if (!id) return;
    setLoading(true);
    libraryApi.getAlbumInfo(id)
      .then((r) => setAlbum(r.data))
      .catch(() => setError(true))
      .finally(() => setLoading(false));
  }, [params.id]);

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center" style={{ background: "#0d0d12" }}>
        <div className="text-sm" style={{ color: "rgba(255,255,255,0.3)" }}>Loading album...</div>
      </div>
    );
  }

  if (error || !album) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center gap-4" style={{ background: "#0d0d12" }}>
        <p className="text-sm text-red-400">Album not found</p>
        <button onClick={() => router.back()} className="text-xs text-white/40 hover:text-white/80">← Go back</button>
      </div>
    );
  }

  const handlePlay = (song: AlbumInfo["songs"][0]) => {
    playSong(
      {
        song_id: song.song_id, title: song.title,
        artist: album.artist, genre: song.genre,
        score: 1, explanation: `From ${album.title}`,
      } as RecommendedSong,
      "analytics",
      album.songs.map((s) => ({
        song_id: s.song_id, title: s.title,
        artist: album.artist, genre: s.genre,
        score: 1, explanation: `From ${album.title}`,
      } as RecommendedSong))
    );
  };

  return (
    <div className="min-h-screen pb-32" style={{ background: "#0d0d12" }}>
      {/* Hero */}
      <div
        className="px-6 pt-12 pb-8"
        style={{ background: "linear-gradient(180deg, rgba(127,119,221,0.15) 0%, #0d0d12 100%)" }}
      >
        <button
          onClick={() => router.back()}
          className="flex items-center gap-1.5 text-xs mb-8 transition-colors"
          style={{ color: "rgba(255,255,255,0.4)" }}
        >
          <ArrowLeft className="w-3.5 h-3.5" /> Back
        </button>

        <div className="flex items-end gap-6">
          {/* Album art placeholder */}
          <div
            className="w-32 h-32 rounded-2xl flex-shrink-0 flex flex-col items-center justify-center"
            style={{ background: "rgba(127,119,221,0.15)", border: "1px solid rgba(127,119,221,0.2)" }}
          >
            <Music className="w-10 h-10 mb-1" style={{ color: "rgba(127,119,221,0.6)" }} />
          </div>

          <div className="min-w-0">
            <p className="text-xs mb-1" style={{ color: "rgba(255,255,255,0.4)" }}>Album</p>
            <h1 className="text-2xl font-bold text-white leading-tight">{album.title}</h1>
            <div className="flex items-center gap-2 mt-2 flex-wrap">
              <Link
                href={`/artists/${album.artist_id}`}
                className="flex items-center gap-1.5 text-sm font-medium hover:underline"
                style={{ color: "rgba(167,139,250,0.9)" }}
              >
                <User className="w-3.5 h-3.5" />
                {album.artist}
              </Link>
              {album.release_year && (
                <span className="text-xs" style={{ color: "rgba(255,255,255,0.3)" }}>
                  · {album.release_year}
                </span>
              )}
              <span className="text-xs" style={{ color: "rgba(255,255,255,0.3)" }}>
                · {album.song_count} songs
              </span>
              {totalDuration(album.songs) && (
                <span className="text-xs flex items-center gap-1" style={{ color: "rgba(255,255,255,0.3)" }}>
                  · <Clock className="w-3 h-3" /> {totalDuration(album.songs)}
                </span>
              )}
            </div>
          </div>
        </div>

        {/* Play all button */}
        {album.songs.length > 0 && (
          <button
            onClick={() => handlePlay(album.songs[0])}
            className="mt-6 flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-medium transition-colors"
            style={{ background: "rgba(127,119,221,0.3)", color: "rgba(167,139,250,0.9)", border: "1px solid rgba(127,119,221,0.3)" }}
          >
            <Play className="w-4 h-4 fill-current" /> Play all
          </button>
        )}
      </div>

      {/* Track list */}
      <div className="px-6 max-w-3xl mx-auto">
        <div className="space-y-1">
          {album.songs.map((song, i) => (
            <div
              key={song.song_id}
              className="flex items-center gap-3 px-3 py-2.5 rounded-xl hover:bg-white/5 transition-colors cursor-pointer group"
              onClick={() => handlePlay(song)}
            >
              {/* Track number */}
              <div className="w-6 text-center flex-shrink-0">
                <span className="text-xs group-hover:hidden" style={{ color: "rgba(255,255,255,0.2)" }}>
                  {i + 1}
                </span>
                <Play className="w-3.5 h-3.5 hidden group-hover:block text-white/50 mx-auto" />
              </div>

              {/* Title + genre */}
              <div className="flex-1 min-w-0">
                <p className="text-sm text-white truncate">{song.title}</p>
                {song.genre && (
                  <p className="text-xs truncate" style={{ color: "rgba(255,255,255,0.3)" }}>{song.genre}</p>
                )}
              </div>

              {/* Tempo pill */}
              {song.tempo && (
                <span
                  className="hidden sm:block text-xs px-2 py-0.5 rounded-full flex-shrink-0"
                  style={{ background: "rgba(255,255,255,0.06)", color: "rgba(255,255,255,0.25)" }}
                >
                  {Math.round(song.tempo)} BPM
                </span>
              )}

              {/* Duration */}
              <span className="text-xs flex-shrink-0 w-10 text-right" style={{ color: "rgba(255,255,255,0.25)" }}>
                {formatDuration(song.duration_s)}
              </span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
