"use client";

import { useState, useCallback, useRef } from "react";
import { Upload, Music2, Dna, Loader2, Save, Play, CheckCircle2,
         AlertCircle, Sparkles, X, Plus } from "lucide-react";
import { useRouter } from "next/navigation";
import { usePlayer } from "@/components/ui/PlayerContext";
import type { RecommendedSong, RecommendationMode } from "@/types";
import api from "@/lib/api";

// ── Types ─────────────────────────────────────────────────────────
interface SongVibe {
  filename:  string;
  vibe:      string;
  energy:    number;
  valence:   number;
  tempo_bpm: number;
}

interface MixtapeResult {
  filenames:       string[];
  song_count:      number;
  method:          "musicnn" | "dsp";
  embedding_dim:   number;
  features:        Record<string, number>;
  query_text:      string;
  per_song_vibes:  SongVibe[];
  recommendations: RecommendedSong[];
  latency_ms:      number;
}

const ACCENT = "#c084fc";
const ACCENT_DIM = "rgba(192,132,252,0.12)";
const ACCENT_BORDER = "rgba(192,132,252,0.25)";
const TEAL = "#2dd4bf";

// ── Mini bar ──────────────────────────────────────────────────────
function Bar({ value, color }: { value: number; color: string }) {
  return (
    <div className="h-1 rounded-full flex-1 overflow-hidden" style={{ background: "rgba(255,255,255,0.06)" }}>
      <div className="h-full rounded-full" style={{ width: `${Math.round(value * 100)}%`, background: color }} />
    </div>
  );
}

// ── Per-song vibe chip ────────────────────────────────────────────
function VibeCard({ v, index }: { v: SongVibe; index: number }) {
  const name = v.filename.replace(/\.[^.]+$/, "").slice(0, 28);
  return (
    <div className="p-3 rounded-xl text-xs space-y-2" style={{ background: ACCENT_DIM, border: `1px solid ${ACCENT_BORDER}` }}>
      <p className="font-medium text-white truncate" title={v.filename}>#{index + 1} {name}</p>
      <p className="italic" style={{ color: "rgba(255,255,255,0.5)" }}>{v.vibe}</p>
      <div className="space-y-1">
        <div className="flex items-center gap-2">
          <span style={{ color: "rgba(255,255,255,0.3)", width: 44 }}>Energy</span>
          <Bar value={v.energy} color="#f97316" />
        </div>
        <div className="flex items-center gap-2">
          <span style={{ color: "rgba(255,255,255,0.3)", width: 44 }}>Mood</span>
          <Bar value={v.valence} color={TEAL} />
        </div>
      </div>
      <p style={{ color: "rgba(255,255,255,0.3)" }}>{v.tempo_bpm} BPM</p>
    </div>
  );
}

// ── Uploaded file pill ────────────────────────────────────────────
function FilePill({ name, onRemove }: { name: string; onRemove: () => void }) {
  const short = name.replace(/\.[^.]+$/, "").slice(0, 22);
  return (
    <div className="flex items-center gap-2 px-3 py-1.5 rounded-full text-xs"
      style={{ background: ACCENT_DIM, border: `1px solid ${ACCENT_BORDER}`, color: ACCENT }}>
      <Music2 className="w-3 h-3 flex-shrink-0" />
      <span className="truncate max-w-[120px]" title={name}>{short}</span>
      <button onClick={onRemove} className="flex-shrink-0 hover:text-white transition-colors">
        <X className="w-3 h-3" />
      </button>
    </div>
  );
}

// ── Song row ──────────────────────────────────────────────────────
function SongRow({ song, index, onPlay, selected, onToggle }: {
  song: RecommendedSong; index: number; onPlay: () => void;
  selected: boolean; onToggle: () => void;
}) {
  return (
    <div onClick={onToggle}
      className="flex items-center gap-3 px-3 py-2.5 rounded-xl cursor-pointer transition-all duration-150 group"
      style={{
        background: selected ? ACCENT_DIM : "transparent",
        border:     selected ? `1px solid ${ACCENT_BORDER}` : "1px solid transparent",
      }}>
      <span className="w-5 text-center text-xs flex-shrink-0" style={{ color: "rgba(255,255,255,0.25)" }}>{index + 1}</span>
      <div className="w-9 h-9 rounded-lg overflow-hidden flex-shrink-0 relative" style={{ background: "rgba(255,255,255,0.06)" }}>
        {song.cover_url
          ? <img src={song.cover_url} alt="" className="w-full h-full object-cover"
              onError={e => { (e.currentTarget as HTMLImageElement).style.display = "none"; }} />
          : <Music2 className="w-4 h-4 absolute inset-0 m-auto" style={{ color: "rgba(255,255,255,0.2)" }} />}
      </div>
      <div className="flex-1 min-w-0">
        <p className="text-sm font-medium text-white truncate">{song.title}</p>
        <p className="text-xs truncate" style={{ color: "rgba(255,255,255,0.4)" }}>{song.artist}</p>
      </div>
      <span className="text-xs flex-shrink-0" style={{ color: "rgba(255,255,255,0.3)" }}>
        {(song.score * 100).toFixed(0)}%
      </span>
      <button onClick={e => { e.stopPropagation(); onPlay(); }}
        className="w-7 h-7 rounded-full flex items-center justify-center flex-shrink-0 opacity-0 group-hover:opacity-100 transition-opacity"
        style={{ background: ACCENT_DIM, color: ACCENT }}>
        <Play className="w-3 h-3 fill-current" />
      </button>
    </div>
  );
}

// ── Main page ─────────────────────────────────────────────────────
export default function MixtapePage() {
  const router = useRouter();
  const { playSong } = usePlayer();

  const [pendingFiles, setPendingFiles] = useState<File[]>([]);
  const [isDragging,   setIsDragging]   = useState(false);
  const [isAnalyzing,  setIsAnalyzing]  = useState(false);
  const [result,       setResult]       = useState<MixtapeResult | null>(null);
  const [error,        setError]        = useState("");
  const [selectedIds,  setSelectedIds]  = useState<Set<number>>(new Set());
  const [saving,       setSaving]       = useState(false);
  const [savedId,      setSavedId]      = useState<number | null>(null);
  const [playlistName, setPlaylistName] = useState("");

  const inputRef = useRef<HTMLInputElement>(null);

  const addFiles = useCallback((incoming: File[]) => {
    const audio = incoming.filter(f => {
      const ext = f.name.rsplit ? "" : f.name.split(".").pop()?.toLowerCase() ?? "";
      return f.type.startsWith("audio/") || ["mp3","wav","flac","m4a","aac","ogg"].includes(ext);
    });
    setPendingFiles(prev => {
      const names = new Set(prev.map(f => f.name));
      const fresh = audio.filter(f => !names.has(f.name));
      return [...prev, ...fresh].slice(0, 10);
    });
    setError("");
    setResult(null);
    setSavedId(null);
  }, []);

  const removeFile = (idx: number) => setPendingFiles(prev => prev.filter((_, i) => i !== idx));

  const onDrop = (e: React.DragEvent) => {
    e.preventDefault(); setIsDragging(false);
    addFiles(Array.from(e.dataTransfer.files));
  };

  const onFileInput = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files) addFiles(Array.from(e.target.files));
    e.target.value = "";
  };

  const analyze = async () => {
    if (pendingFiles.length < 2) {
      setError("Add at least 2 songs to build a Mixtape DNA.");
      return;
    }
    setError(""); setIsAnalyzing(true); setResult(null); setSelectedIds(new Set());

    const form = new FormData();
    pendingFiles.forEach(f => form.append("files", f));
    form.append("count", "20");

    try {
      const res = await api.post("/api/v1/mixtape/analyze", form, {
        headers: { "Content-Type": "multipart/form-data" },
        timeout: 180_000,
      });
      setResult(res.data);
      const names = res.data.filenames as string[];
      setPlaylistName(names.slice(0, 2).map((n: string) => n.replace(/\.[^.]+$/, "")).join(" + ") + " DNA Mix");
      setSelectedIds(new Set((res.data.recommendations as RecommendedSong[]).map(r => r.song_id)));
    } catch (err: any) {
      const msg = err?.response?.data?.detail || err.message || "Analysis failed.";
      setError(typeof msg === "string" ? msg : JSON.stringify(msg));
    } finally {
      setIsAnalyzing(false);
    }
  };

  const toggleSelect = (id: number) => setSelectedIds(prev => {
    const next = new Set(prev);
    next.has(id) ? next.delete(id) : next.add(id);
    return next;
  });

  const handleSave = async () => {
    if (!result || !selectedIds.size || !playlistName.trim()) return;
    setSaving(true);
    const form = new FormData();
    form.append("name", playlistName.trim());
    form.append("song_ids", Array.from(selectedIds).join(","));
    try {
      const res = await api.post("/api/v1/mixtape/save", form);
      setSavedId(res.data.playlist_id);
    } catch (err: any) {
      setError("Could not save: " + (err?.response?.data?.detail || err.message));
    } finally {
      setSaving(false);
    }
  };

  const feat = result?.features;

  return (
    <div className="min-h-screen" style={{ background: "var(--bg)" }}>

      {/* Header */}
      <div className="sticky top-0 z-10 px-5 py-4"
        style={{ background: "rgba(7,7,15,0.85)", backdropFilter: "blur(20px)", borderBottom: "1px solid rgba(255,255,255,0.06)" }}>
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 rounded-xl flex items-center justify-center"
            style={{ background: "linear-gradient(135deg, #c084fc, #2dd4bf)" }}>
            <Dna className="w-4 h-4 text-white" />
          </div>
          <div>
            <h1 className="font-display font-bold text-xl text-white">Mixtape DNA</h1>
            <p className="text-xs" style={{ color: "rgba(255,255,255,0.35)" }}>
              Upload 2–10 songs · Blend their sonic fingerprints · Get matched recommendations
            </p>
          </div>
        </div>
      </div>

      <div className="p-5 max-w-4xl space-y-5">

        {/* Drop zone */}
        <div className="rounded-2xl transition-all duration-200 cursor-pointer"
          style={{
            border:     isDragging ? `2px dashed ${ACCENT}` : "2px dashed rgba(255,255,255,0.10)",
            background: isDragging ? ACCENT_DIM : "rgba(255,255,255,0.02)",
            minHeight:  "140px",
          }}
          onDragOver={e => { e.preventDefault(); setIsDragging(true); }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={onDrop}
          onClick={() => !isAnalyzing && inputRef.current?.click()}>
          <input ref={inputRef} type="file" accept="audio/*" multiple className="hidden" onChange={onFileInput} />

          <div className="flex flex-col items-center justify-center py-10 gap-3">
            <div className="w-14 h-14 rounded-2xl flex items-center justify-center"
              style={{ background: ACCENT_DIM, border: `1px solid ${ACCENT_BORDER}` }}>
              <Upload className="w-7 h-7" style={{ color: ACCENT }} />
            </div>
            <div className="text-center">
              <p className="font-display font-semibold text-white">
                {pendingFiles.length > 0 ? "Drop more songs or click to add" : "Drop your songs here"}
              </p>
              <p className="text-sm mt-0.5" style={{ color: "rgba(255,255,255,0.4)" }}>
                2–10 songs · MP3, WAV, FLAC, M4A
              </p>
            </div>
          </div>
        </div>

        {/* Queued files */}
        {pendingFiles.length > 0 && (
          <div className="space-y-3">
            <div className="flex flex-wrap gap-2">
              {pendingFiles.map((f, i) => (
                <FilePill key={f.name + i} name={f.name} onRemove={() => removeFile(i)} />
              ))}
              {pendingFiles.length < 10 && (
                <button onClick={() => inputRef.current?.click()}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs transition-opacity hover:opacity-70"
                  style={{ background: "rgba(255,255,255,0.04)", border: "1px dashed rgba(255,255,255,0.15)", color: "rgba(255,255,255,0.4)" }}>
                  <Plus className="w-3 h-3" /> Add more
                </button>
              )}
            </div>

            <div className="flex items-center gap-3">
              <p className="text-sm flex-1" style={{ color: "rgba(255,255,255,0.4)" }}>
                {pendingFiles.length} song{pendingFiles.length !== 1 ? "s" : ""} queued
                {pendingFiles.length < 2 ? " — add at least 2 to analyze" : " — ready to blend"}
              </p>
              <button onClick={analyze} disabled={isAnalyzing || pendingFiles.length < 2}
                className="flex items-center gap-2 px-5 py-2.5 rounded-xl font-medium text-sm transition-opacity disabled:opacity-40"
                style={{ background: `linear-gradient(135deg, ${ACCENT}, ${TEAL})`, color: "white" }}>
                {isAnalyzing
                  ? <><Loader2 className="w-4 h-4 animate-spin" /> Analyzing…</>
                  : <><Dna className="w-4 h-4" /> Blend DNA</>}
              </button>
            </div>

            {isAnalyzing && (
              <div className="flex items-center gap-3 px-4 py-3 rounded-xl text-sm"
                style={{ background: ACCENT_DIM, border: `1px solid ${ACCENT_BORDER}` }}>
                <Loader2 className="w-4 h-4 animate-spin flex-shrink-0" style={{ color: ACCENT }} />
                <div>
                  <p className="font-medium text-white">Blending {pendingFiles.length} songs…</p>
                  <p style={{ color: "rgba(255,255,255,0.45)" }}>
                    MusiCNN extracting 200D embeddings · averaging into one fingerprint
                  </p>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Error */}
        {error && (
          <div className="flex items-center gap-3 px-4 py-3 rounded-xl"
            style={{ background: "rgba(248,113,113,0.08)", border: "1px solid rgba(248,113,113,0.2)" }}>
            <AlertCircle className="w-4 h-4 flex-shrink-0" style={{ color: "rgb(248,113,113)" }} />
            <p className="text-sm" style={{ color: "rgb(248,113,113)" }}>{error}</p>
          </div>
        )}

        {/* Results */}
        {result && (
          <>
            {/* DNA fingerprint */}
            <div className="rounded-2xl p-5 space-y-4"
              style={{ background: "rgba(255,255,255,0.02)", border: "1px solid rgba(255,255,255,0.06)" }}>
              <div className="flex items-start justify-between gap-4 flex-wrap">
                <div>
                  <h2 className="font-display font-bold text-white">Mixtape DNA Fingerprint</h2>
                  <p className="text-xs mt-0.5" style={{ color: "rgba(255,255,255,0.35)" }}>
                    {result.song_count} songs blended · {result.method === "musicnn"
                      ? `MusiCNN ${result.embedding_dim}D deep embedding`
                      : "DSP feature extraction"}
                  </p>
                </div>
                <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium"
                  style={{ background: ACCENT_DIM, border: `1px solid ${ACCENT_BORDER}`, color: ACCENT }}>
                  <Dna className="w-3 h-3" />
                  {result.method === "musicnn" ? "Deep Learning · CNN on MSD" : "DSP · fallback mode"}
                </div>
              </div>

              {/* Blended vibe */}
              <div className="flex items-center gap-2 px-3 py-2 rounded-xl"
                style={{ background: "rgba(192,132,252,0.06)", border: "1px solid rgba(192,132,252,0.12)" }}>
                <Sparkles className="w-3.5 h-3.5 flex-shrink-0" style={{ color: ACCENT }} />
                <p className="text-sm italic" style={{ color: "rgba(255,255,255,0.7)" }}>
                  Blended vibe: "{result.query_text}"
                </p>
              </div>

              {/* Feature bars */}
              {feat && (
                <div className="grid grid-cols-2 gap-x-6 gap-y-3">
                  {[
                    { label: "Energy",       value: feat.energy,            color: "#f97316" },
                    { label: "Danceability", value: feat.danceability,      color: ACCENT },
                    { label: "Mood",         value: feat.valence,           color: TEAL },
                    { label: "Tempo",        value: feat.tempo / 200,       color: "#4f8ef7" },
                  ].map(f => (
                    <div key={f.label} className="space-y-1">
                      <div className="flex justify-between text-xs" style={{ color: "rgba(255,255,255,0.5)" }}>
                        <span>{f.label}</span>
                        <span style={{ color: f.color }}>{Math.round(f.value * 100)}%</span>
                      </div>
                      <div className="h-1.5 rounded-full overflow-hidden" style={{ background: "rgba(255,255,255,0.06)" }}>
                        <div className="h-full rounded-full transition-all duration-700"
                          style={{ width: `${Math.round(f.value * 100)}%`, background: f.color }} />
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {/* Per-song vibes */}
              {result.per_song_vibes.length > 0 && (
                <div>
                  <p className="text-xs font-semibold mb-2" style={{ color: "rgba(255,255,255,0.3)" }}>
                    INDIVIDUAL SONG VIBES
                  </p>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                    {result.per_song_vibes.map((v, i) => <VibeCard key={i} v={v} index={i} />)}
                  </div>
                </div>
              )}

              <p className="text-xs" style={{ color: "rgba(255,255,255,0.25)" }}>
                Analyzed in {result.latency_ms}ms
              </p>
            </div>

            {/* Recommendations */}
            <div className="rounded-2xl overflow-hidden"
              style={{ background: "rgba(255,255,255,0.02)", border: "1px solid rgba(255,255,255,0.06)" }}>
              <div className="px-4 py-3 flex items-center justify-between"
                style={{ borderBottom: "1px solid rgba(255,255,255,0.06)" }}>
                <div>
                  <h2 className="font-display font-bold text-white">DNA-Matched Playlist</h2>
                  <p className="text-xs mt-0.5" style={{ color: "rgba(255,255,255,0.35)" }}>
                    {result.recommendations.length} songs · {selectedIds.size} selected
                  </p>
                </div>
                <button className="text-xs px-3 py-1.5 rounded-lg"
                  style={{ background: "rgba(255,255,255,0.05)", color: "rgba(255,255,255,0.4)" }}
                  onClick={() => {
                    if (selectedIds.size === result.recommendations.length)
                      setSelectedIds(new Set());
                    else setSelectedIds(new Set(result.recommendations.map(r => r.song_id)));
                  }}>
                  {selectedIds.size === result.recommendations.length ? "Deselect all" : "Select all"}
                </button>
              </div>

              <div className="p-2 max-h-96 overflow-y-auto">
                {result.recommendations.map((song, i) => (
                  <SongRow key={song.song_id} song={song} index={i}
                    selected={selectedIds.has(song.song_id)}
                    onToggle={() => toggleSelect(song.song_id)}
                    onPlay={() => playSong(song, "hybrid" as RecommendationMode, result.recommendations)} />
                ))}
              </div>

              {/* Save bar */}
              {savedId ? (
                <div className="px-4 py-3 flex items-center gap-3"
                  style={{ borderTop: "1px solid rgba(255,255,255,0.06)", background: "rgba(45,212,191,0.06)" }}>
                  <CheckCircle2 className="w-4 h-4" style={{ color: TEAL }} />
                  <span className="text-sm flex-1" style={{ color: TEAL }}>Playlist saved!</span>
                  <button onClick={() => router.push(`/library/playlists/${savedId}`)}
                    className="text-xs px-3 py-1.5 rounded-lg"
                    style={{ background: "rgba(45,212,191,0.12)", color: TEAL, border: `1px solid rgba(45,212,191,0.2)` }}>
                    View playlist →
                  </button>
                </div>
              ) : (
                <div className="px-4 py-3 flex items-center gap-3"
                  style={{ borderTop: "1px solid rgba(255,255,255,0.06)" }}>
                  <input value={playlistName} onChange={e => setPlaylistName(e.target.value)}
                    placeholder="Playlist name…"
                    className="flex-1 bg-transparent text-sm text-white outline-none placeholder:text-white/25" />
                  <button onClick={handleSave}
                    disabled={saving || !selectedIds.size || !playlistName.trim()}
                    className="flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-medium disabled:opacity-40"
                    style={{ background: ACCENT_DIM, color: ACCENT, border: `1px solid ${ACCENT_BORDER}` }}>
                    {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
                    Save {selectedIds.size > 0 ? `(${selectedIds.size})` : ""}
                  </button>
                </div>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
