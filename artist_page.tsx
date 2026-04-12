"use client";

import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { Music, ArrowLeft, Disc, Play } from "lucide-react";
import { libraryApi } from "@/lib/api";
import { usePlayer } from "@/components/ui/PlayerContext";
import type { RecommendedSong } from "@/types";
import Link from "next/link";

interface ArtistProfile {
  artist_id:  number;
  name:       string;
  mb_id?:     string;
  song_count: number;
  genres:     string[];
  top_songs:  {
    song_id:    number;
    title:      string;
    genre?:     string;
    album?:     string;
    play_count: number;
    duration_s?: number;
  }[];
  albums: {
    album_id:     number;
    title:        string;
    release_year?: number;
    song_count:   number;
  }[];
}

function formatDuration(s?: number) {
  if (!s) return "";
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

function getInitials(name: string) {
  return name.split(" ").map((w) => w[0]).join("").slice(0, 2).toUpperCase();
}

const GENRE_COLORS: Record<string, string> = {
  Rock: "#E84C4C", Electronic: "#4C9BE8", Jazz: "#E8A84C",
  Pop: "#E84CA0", "Hip-Hop": "#9BE84C", Classical: "#4CE8D8",
  "R&B": "#E84C9B", Country: "#E8C44C", Metal: "#888", Indie: "#A84CE8",
};

export default function ArtistPage() {
  const params  = useParams();
  const router  = useRouter();
  const { playSong } = usePlayer();

  const [artist,  setArtist]  = useState<ArtistProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [error,   setError]   = useState(false);

  useEffect(() => {
    const id = Number(params.id);
    if (!id) return;
    setLoading(true);
    libraryApi.getArtistProfile(id)
      .then((r) => setArtist(r.data))
      .catch(() => setError(true))
      .finally(() => setLoading(false));
  }, [params.id]);

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center" style={{ background: "#0d0d12" }}>
        <div className="text-sm" style={{ color: "rgba(255,255,255,0.3)" }}>Loading artist...</div>
      </div>
    );
  }

  if (error || !artist) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center gap-4" style={{ background: "#0d0d12" }}>
        <p className="text-sm text-red-400">Artist not found</p>
        <button onClick={() => router.back()} className="text-xs text-white/40 hover:text-white/80">← Go back</button>
      </div>
    );
  }

  const accentColor = GENRE_COLORS[artist.genres[0]] || "#7F77DD";

  return (
    <div className="min-h-screen pb-32" style={{ background: "#0d0d12" }}>
      {/* Hero */}
      <div
        className="px-6 pt-12 pb-8 relative overflow-hidden"
        style={{ background: `linear-gradient(180deg, ${accentColor}22 0%, #0d0d12 100%)` }}
      >
        <button
          onClick={() => router.back()}
          className="flex items-center gap-1.5 text-xs mb-8 transition-colors"
          style={{ color: "rgba(255,255,255,0.4)" }}
        >
          <ArrowLeft className="w-3.5 h-3.5" /> Back
        </button>

        <div className="flex items-end gap-6">
          {/* Avatar */}
          <div
            className="w-28 h-28 rounded-2xl flex items-center justify-center flex-shrink-0 text-3xl font-semibold"
            style={{ background: `${accentColor}33`, color: accentColor, border: `1px solid ${accentColor}44` }}
          >
            {getInitials(artist.name)}
          </div>

          <div>
            <p className="text-xs mb-1" style={{ color: "rgba(255,255,255,0.4)" }}>Artist</p>
            <h1 className="text-3xl font-bold text-white">{artist.name}</h1>
            <div className="flex items-center gap-3 mt-2 flex-wrap">
              {artist.genres.slice(0, 3).map((g) => (
                <span
                  key={g}
                  className="text-xs px-2.5 py-1 rounded-full"
                  style={{ background: `${GENRE_COLORS[g] || accentColor}22`, color: GENRE_COLORS[g] || accentColor }}
                >
                  {g}
                </span>
              ))}
              <span className="text-xs" style={{ color: "rgba(255,255,255,0.3)" }}>
                {artist.song_count} songs
              </span>
            </div>
          </div>
        </div>
      </div>

      <div className="px-6 max-w-3xl mx-auto space-y-8">
        {/* Top songs */}
        <div>
          <h2 className="text-sm font-medium text-white mb-3">Popular songs</h2>
          <div className="space-y-1">
            {artist.top_songs.slice(0, 10).map((song, i) => (
              <div
                key={song.song_id}
                className="flex items-center gap-3 px-3 py-2.5 rounded-xl hover:bg-white/5 transition-colors cursor-pointer group"
                onClick={() =>
                  playSong(
                    { song_id: song.song_id, title: song.title, artist: artist.name,
                      album: song.album, genre: song.genre, score: 1, explanation: "" } as RecommendedSong,
                    "analytics"
                  )
                }
              >
                <span className="w-5 text-xs text-center flex-shrink-0" style={{ color: "rgba(255,255,255,0.2)" }}>
                  {i + 1}
                </span>
                <div
                  className="w-9 h-9 rounded-lg flex-shrink-0 flex items-center justify-center"
                  style={{ background: "rgba(255,255,255,0.06)" }}
                >
                  <Music className="w-4 h-4 text-white/20" />
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-sm text-white truncate">{song.title}</p>
                  {song.album && (
                    <p className="text-xs truncate" style={{ color: "rgba(255,255,255,0.35)" }}>{song.album}</p>
                  )}
                </div>
                {song.genre && (
                  <span className="hidden sm:block text-xs px-2 py-0.5 rounded-full flex-shrink-0"
                        style={{ background: "rgba(255,255,255,0.06)", color: "rgba(255,255,255,0.3)" }}>
                    {song.genre}
                  </span>
                )}
                <span className="text-xs flex-shrink-0" style={{ color: "rgba(255,255,255,0.25)" }}>
                  {formatDuration(song.duration_s)}
                </span>
                <Play className="w-3.5 h-3.5 text-white/0 group-hover:text-white/50 transition-colors flex-shrink-0" />
              </div>
            ))}
          </div>
        </div>

        {/* Albums */}
        {artist.albums.length > 0 && (
          <div>
            <h2 className="text-sm font-medium text-white mb-3">Albums</h2>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              {artist.albums.map((album) => (
                <Link
                  key={album.album_id}
                  href={`/albums/${album.album_id}`}
                  className="rounded-xl p-4 transition-colors hover:bg-white/8 cursor-pointer"
                  style={{ background: "rgba(255,255,255,0.04)", border: "1px solid rgba(255,255,255,0.06)" }}
                >
                  <div
                    className="w-10 h-10 rounded-lg flex items-center justify-center mb-3"
                    style={{ background: `${accentColor}22` }}
                  >
                    <Disc className="w-5 h-5" style={{ color: accentColor }} />
                  </div>
                  <p className="text-sm font-medium text-white truncate">{album.title}</p>
                  <p className="text-xs mt-1" style={{ color: "rgba(255,255,255,0.3)" }}>
                    {album.release_year || "Unknown year"} · {album.song_count} songs
                  </p>
                </Link>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
