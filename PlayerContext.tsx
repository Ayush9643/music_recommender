"use client";
import {
  createContext, useContext, useState, useRef,
  useCallback, useEffect,
} from "react";
import type { RecommendedSong, RecommendationMode } from "@/types";
import { recommendApi } from "@/lib/api";

export interface QueueItem extends RecommendedSong {
  mode:    RecommendationMode;
  queueId: string;
}

interface PlayerState {
  currentSong:    QueueItem | null;
  queue:          QueueItem[];
  isPlaying:      boolean;
  progress:       number;
  duration:       number;
  volume:         number;
  youtubeVideoId: string | null;
  isLoadingYT:    boolean;
  showQueue:      boolean;
  likedSongs:     Set<number>;
}

interface PlayerActions {
  playSong:        (song: RecommendedSong, mode: RecommendationMode, queue?: RecommendedSong[]) => void;
  togglePlay:      () => void;
  next:            () => void;
  prev:            () => void;
  seek:            (pct: number) => void;
  setVolume:       (v: number) => void;
  toggleQueue:     () => void;
  reorderQueue:    (from: number, to: number) => void;
  removeFromQueue: (queueId: string) => void;
  addToQueue:      (song: RecommendedSong, mode: RecommendationMode) => void;
  toggleLike:      (songId: number) => void;
  isLiked:         (songId: number) => boolean;
}

const PlayerContext = createContext<(PlayerState & PlayerActions) | null>(null);
const API_BASE = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";

export function PlayerProvider({ children }: { children: React.ReactNode }) {
  const [currentSong,    setCurrentSong]    = useState<QueueItem | null>(null);
  const [queue,          setQueue]          = useState<QueueItem[]>([]);
  const [isPlaying,      setIsPlaying]      = useState(false);
  const [progress,       setProgress]       = useState(0);
  const [duration,       setDuration]       = useState(0);
  const [volume,         setVolumeState]    = useState(0.8);
  const [youtubeVideoId, setYoutubeVideoId] = useState<string | null>(null);
  const [isLoadingYT,    setIsLoadingYT]    = useState(false);
  const [showQueue,      setShowQueue]      = useState(false);
  const [likedSongs,     setLikedSongs]     = useState<Set<number>>(new Set());

  const iframeRef      = useRef<HTMLIFrameElement | null>(null);
  const tickerRef      = useRef<ReturnType<typeof setInterval> | null>(null);
  const currentTimeRef = useRef(0);   // tracks actual current time in seconds
  const durationRef    = useRef(0);
  const isPlayingRef   = useRef(false);
  const queueRef       = useRef(queue);
  queueRef.current     = queue;

  // ── Ticker — runs every 500ms while playing ──────────────────
  // YouTube doesn't push continuous updates, so we increment locally
  // and sync when YouTube does send a real timestamp.

  const startTicker = useCallback(() => {
    if (tickerRef.current) return;
    tickerRef.current = setInterval(() => {
      if (!isPlayingRef.current || durationRef.current === 0) return;
      currentTimeRef.current = Math.min(
        currentTimeRef.current + 0.5,
        durationRef.current,
      );
      setProgress((currentTimeRef.current / durationRef.current) * 100);
    }, 500);
  }, []);

  const stopTicker = useCallback(() => {
    if (tickerRef.current) {
      clearInterval(tickerRef.current);
      tickerRef.current = null;
    }
  }, []);

  // keep isPlayingRef in sync
  useEffect(() => {
    isPlayingRef.current = isPlaying;
    if (isPlaying) startTicker();
    else           stopTicker();
  }, [isPlaying, startTicker, stopTicker]);

  // ── YouTube postMessage API ──────────────────────────────────

  const sendYTCommand = useCallback((func: string, args: unknown[] = []) => {
    iframeRef.current?.contentWindow?.postMessage(
      JSON.stringify({ event: "command", func, args }),
      "*",
    );
  }, []);

  const handleIframeLoad = useCallback(() => {
    // Tell YouTube we want to receive events
    iframeRef.current?.contentWindow?.postMessage(
      JSON.stringify({ event: "listening", id: 1, channel: "widget" }),
      "*",
    );
    sendYTCommand("setVolume", [Math.round(volume * 100)]);
  }, [sendYTCommand, volume]);

  // Listen for messages from the YouTube iframe
  useEffect(() => {
    const handler = (e: MessageEvent) => {
      let data: any;
      try { data = JSON.parse(e.data); } catch { return; }

      if (data.event === "infoDelivery" && data.info) {
        // Sync our local timer with YouTube's real currentTime when available
        if (data.info.currentTime != null) {
          currentTimeRef.current = data.info.currentTime;
        }
        if (data.info.duration != null && data.info.duration > 0) {
          durationRef.current = data.info.duration;
          setDuration(data.info.duration);
        }
        // Force a progress update from real data
        if (durationRef.current > 0) {
          setProgress((currentTimeRef.current / durationRef.current) * 100);
        }
      }

      if (data.event === "onStateChange") {
        // 1 = playing, 2 = paused, 0 = ended
        if (data.info === 1) {
          setIsPlaying(true);
        }
        if (data.info === 2) {
          setIsPlaying(false);
        }
        if (data.info === 0) {
          // Song ended — play next
          const q = queueRef.current;
          if (q.length > 0) {
            const [nextSong, ...rest] = q;
            setQueue(rest);
            setCurrentSong(nextSong);
            setIsPlaying(true);
            currentTimeRef.current = 0;
            durationRef.current    = 0;
            setProgress(0);
            setDuration(0);
            fetchYouTubeIdInner(nextSong.song_id);
            recommendApi.logPlay({ song_id: nextSong.song_id }).catch(() => {});
          } else {
            setIsPlaying(false);
            stopTicker();
          }
        }
      }
    };

    window.addEventListener("message", handler);
    return () => window.removeEventListener("message", handler);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stopTicker]);

  // ── Core helpers ─────────────────────────────────────────────

  const fetchYouTubeIdInner = useCallback(async (songId: number) => {
    setIsLoadingYT(true);
    setYoutubeVideoId(null);
    currentTimeRef.current = 0;
    durationRef.current    = 0;
    setProgress(0);
    setDuration(0);
    try {
      const token = localStorage.getItem("access_token") || "";
      const res   = await fetch(`${API_BASE}/api/v1/youtube/${songId}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
      if (data.video_id) setYoutubeVideoId(data.video_id);
    } catch {
      // non-critical
    } finally {
      setIsLoadingYT(false);
    }
  }, []);

  const playSong = useCallback(
    (song: RecommendedSong, mode: RecommendationMode, newQueue?: RecommendedSong[]) => {
      const item: QueueItem = { ...song, mode, queueId: `${song.song_id}-${Date.now()}` };
      setCurrentSong(item);
      setIsPlaying(true);
      currentTimeRef.current = 0;
      durationRef.current    = 0;
      setProgress(0);
      setDuration(0);

      if (newQueue) {
        const rest = newQueue
          .filter((s) => s.song_id !== song.song_id)
          .map((s, i) => ({ ...s, mode, queueId: `${s.song_id}-${Date.now()}-${i}` }));
        setQueue(rest);
      }

      recommendApi.logPlay({ song_id: song.song_id }).catch(() => {});
      fetchYouTubeIdInner(song.song_id);
    },
    [fetchYouTubeIdInner],
  );

  const togglePlay = useCallback(() => {
    setIsPlaying((p) => {
      if (p) sendYTCommand("pauseVideo");
      else   sendYTCommand("playVideo");
      return !p;
    });
  }, [sendYTCommand]);

  const next = useCallback(() => {
    const q = queueRef.current;
    if (q.length === 0) return;
    const [nextSong, ...rest] = q;
    setQueue(rest);
    setCurrentSong(nextSong);
    setIsPlaying(true);
    currentTimeRef.current = 0;
    durationRef.current    = 0;
    setProgress(0);
    setDuration(0);
    fetchYouTubeIdInner(nextSong.song_id);
    recommendApi.logPlay({ song_id: nextSong.song_id }).catch(() => {});
  }, [fetchYouTubeIdInner]);

  const prev = useCallback(() => {
    sendYTCommand("seekTo", [0, true]);
    currentTimeRef.current = 0;
    setProgress(0);
  }, [sendYTCommand]);

  const seek = useCallback((pct: number) => {
    if (durationRef.current > 0) {
      const secs = (pct / 100) * durationRef.current;
      sendYTCommand("seekTo", [secs, true]);
      currentTimeRef.current = secs;
    }
    setProgress(pct);
  }, [sendYTCommand]);

  const setVolume = useCallback((v: number) => {
    setVolumeState(v);
    sendYTCommand("setVolume", [Math.round(v * 100)]);
    if (v === 0) sendYTCommand("mute");
    else         sendYTCommand("unMute");
  }, [sendYTCommand]);

  const toggleQueue     = useCallback(() => setShowQueue((s) => !s), []);
  const reorderQueue    = useCallback((from: number, to: number) => {
    setQueue((q) => {
      const next = [...q];
      const [item] = next.splice(from, 1);
      next.splice(to, 0, item);
      return next;
    });
  }, []);
  const removeFromQueue = useCallback(
    (queueId: string) => setQueue((q) => q.filter((s) => s.queueId !== queueId)),
    [],
  );
  const addToQueue = useCallback((song: RecommendedSong, mode: RecommendationMode) => {
    setQueue((q) => [...q, { ...song, mode, queueId: `${song.song_id}-${Date.now()}` }]);
  }, []);

  const toggleLike = useCallback((songId: number) => {
    setLikedSongs((prev) => {
      const next  = new Set(prev);
      const liked = !next.has(songId);
      if (liked) next.add(songId);
      else next.delete(songId);
      recommendApi.logPlay({ song_id: songId, liked }).catch(() => {});
      return next;
    });
  }, []);

  const isLiked = useCallback(
    (songId: number) => likedSongs.has(songId),
    [likedSongs],
  );

  return (
    <PlayerContext.Provider
      value={{
        currentSong, queue, isPlaying, progress, duration, volume,
        youtubeVideoId, isLoadingYT, showQueue, likedSongs,
        playSong, togglePlay, next, prev, seek, setVolume,
        toggleQueue, reorderQueue, removeFromQueue, addToQueue,
        toggleLike, isLiked,
      }}
    >
      {children}

      {youtubeVideoId && (
        <iframe
          ref={iframeRef}
          src={`https://www.youtube.com/embed/${youtubeVideoId}?autoplay=1&enablejsapi=1&origin=${typeof window !== "undefined" ? window.location.origin : ""}`}
          allow="autoplay"
          title="audio"
          onLoad={handleIframeLoad}
          style={{
            position:      "fixed",
            width:         1,
            height:        1,
            opacity:       0,
            pointerEvents: "none",
            bottom:        0,
            left:          0,
          }}
        />
      )}
    </PlayerContext.Provider>
  );
}

export function usePlayer() {
  const ctx = useContext(PlayerContext);
  if (!ctx) throw new Error("usePlayer must be used within PlayerProvider");
  return ctx;
}
