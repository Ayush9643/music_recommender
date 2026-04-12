"use client";

// ✅ Fix: clicking play on a queue item now removes it from the queue first.
//         Old code called playSong() without removing, so the song would remain
//         in the queue AND become currentSong — causing it to play again when
//         auto-advance reached its original position.

import { usePlayer } from "@/components/ui/PlayerContext";
import { X, GripVertical, Music, ListMusic } from "lucide-react";
import { useRef, useState } from "react";
import { clsx } from "clsx";
import { MODE_META } from "@/types";

export function QueuePanel() {
  const {
    queue, currentSong, showQueue, toggleQueue,
    reorderQueue, removeFromQueue, playSong,
  } = usePlayer();

  const dragItem = useRef<number | null>(null);
  const dragOver = useRef<number | null>(null);
  const [dragging, setDragging] = useState<number | null>(null);
  const [dragTarget, setDragTarget] = useState<number | null>(null);

  if (!showQueue) return null;

  const handleDragStart = (i: number) => {
    dragItem.current = i;
    setDragging(i);
  };

  const handleDragEnter = (i: number) => {
    dragOver.current = i;
    setDragTarget(i);
  };

  const handleDragEnd = () => {
    if (
      dragItem.current !== null &&
      dragOver.current !== null &&
      dragItem.current !== dragOver.current
    ) {
      reorderQueue(dragItem.current, dragOver.current);
    }
    dragItem.current = null;
    dragOver.current = null;
    setDragging(null);
    setDragTarget(null);
  };

  return (
    <div
      className="fixed right-0 top-0 bottom-20 z-30 w-72 sm:w-80 flex flex-col slide-in-right"
      style={{
        background:     "rgba(10,10,14,0.98)",
        borderLeft:     "1px solid rgba(255,255,255,0.07)",
        backdropFilter: "blur(24px)",
      }}
    >
      {/* Header */}
      <div
        className="flex items-center justify-between px-4 py-3.5 flex-shrink-0"
        style={{ borderBottom: "1px solid rgba(255,255,255,0.06)" }}
      >
        <div className="flex items-center gap-2">
          <ListMusic className="w-4 h-4 text-white/40" />
          <h3 className="text-sm font-semibold text-white">Queue</h3>
          {queue.length > 0 && (
            <span
              className="text-xs px-1.5 py-0.5 rounded-full font-mono"
              style={{ background: "rgba(255,255,255,0.07)", color: "rgba(255,255,255,0.4)" }}
            >
              {queue.length}
            </span>
          )}
        </div>
        <button
          onClick={toggleQueue}
          className="p-1.5 rounded-lg text-white/30 hover:text-white transition-colors"
          aria-label="Close queue"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto">
        {/* Now Playing */}
        {currentSong && (
          <div className="px-3 pt-3 pb-2">
            <p className="text-xs font-semibold mb-2 px-1 tracking-wide"
               style={{ color: "rgba(255,255,255,0.28)" }}>
              NOW PLAYING
            </p>
            <div
              className="flex items-center gap-2.5 p-2.5 rounded-xl"
              style={{ background: "rgba(255,255,255,0.05)" }}
            >
              <div className="w-9 h-9 rounded-lg flex-shrink-0 overflow-hidden">
                {currentSong.cover_url ? (
                  <img src={currentSong.cover_url} alt="" className="w-full h-full object-cover" />
                ) : (
                  <div className="w-full h-full bg-white/10 flex items-center justify-center">
                    <Music className="w-3 h-3 text-white/30" />
                  </div>
                )}
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-xs font-medium truncate text-white">{currentSong.title}</p>
                <p className="text-xs truncate text-white/40">{currentSong.artist}</p>
              </div>
              <span
                className="text-xs px-1.5 py-0.5 rounded-full flex-shrink-0 font-medium"
                style={{
                  background: `color-mix(in srgb, var(--${currentSong.mode}) 15%, transparent)`,
                  color:      `var(--${currentSong.mode})`,
                }}
              >
                {MODE_META[currentSong.mode].icon}
              </span>
              <div className="flex gap-px items-end h-3 flex-shrink-0">
                <div className="w-0.5 rounded-full eq-bar-1" style={{ background: `var(--${currentSong.mode})` }} />
                <div className="w-0.5 rounded-full eq-bar-2" style={{ background: `var(--${currentSong.mode})` }} />
                <div className="w-0.5 rounded-full eq-bar-3" style={{ background: `var(--${currentSong.mode})` }} />
              </div>
            </div>
          </div>
        )}

        {/* Up Next */}
        <div className="px-3 pt-3 pb-20">
          <p className="text-xs font-semibold mb-2 px-1 tracking-wide"
             style={{ color: "rgba(255,255,255,0.28)" }}>
            NEXT UP {queue.length > 0 && `· ${queue.length}`}
          </p>

          {queue.length === 0 ? (
            <div className="text-center py-10 space-y-2">
              <div className="w-10 h-10 rounded-xl bg-white/[4%] flex items-center justify-center mx-auto">
                <ListMusic className="w-5 h-5 text-white/15" />
              </div>
              <p className="text-xs text-white/20">Queue is empty</p>
              <p className="text-xs text-white/12 leading-relaxed px-4">
                Add songs from the recommendations
              </p>
            </div>
          ) : (
            <div className="space-y-0.5">
              {queue.map((song, i) => (
                <div
                  key={song.queueId}
                  draggable
                  onDragStart={() => handleDragStart(i)}
                  onDragEnter={() => handleDragEnter(i)}
                  onDragEnd={handleDragEnd}
                  onDragOver={(e) => e.preventDefault()}
                  className={clsx(
                    "flex items-center gap-2 p-2 rounded-xl group transition-all cursor-grab active:cursor-grabbing",
                    dragging === i    && "opacity-40",
                    dragTarget === i && dragging !== i && "border border-white/20 bg-white/[4%]",
                    dragging !== i && dragTarget !== i && "hover:bg-white/[4%] border border-transparent",
                  )}
                >
                  <GripVertical
                    className="w-3 h-3 flex-shrink-0 opacity-0 group-hover:opacity-25 transition-opacity text-white"
                  />
                  <div className="w-8 h-8 rounded-lg flex-shrink-0 overflow-hidden relative">
                    {song.cover_url ? (
                      <img src={song.cover_url} alt="" className="w-full h-full object-cover" />
                    ) : (
                      <div className="w-full h-full bg-white/10 flex items-center justify-center">
                        <Music className="w-3 h-3 text-white/30" />
                      </div>
                    )}
                    {/* ✅ Fix: remove from queue BEFORE playSong to prevent double-play */}
                    <button
                      onClick={() => {
                        removeFromQueue(song.queueId);
                        playSong(song, song.mode);
                      }}
                      className="absolute inset-0 bg-black/60 opacity-0 group-hover:opacity-100 flex items-center justify-center transition-opacity"
                      aria-label={`Play ${song.title}`}
                    >
                      <span className="text-white text-xs">▶</span>
                    </button>
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-xs font-medium truncate text-white">{song.title}</p>
                    <p className="text-xs truncate text-white/38">{song.artist}</p>
                  </div>
                  <button
                    onClick={() => removeFromQueue(song.queueId)}
                    className="opacity-0 group-hover:opacity-100 transition-opacity text-white/25 hover:text-white/70 p-1 flex-shrink-0"
                    aria-label={`Remove ${song.title} from queue`}
                  >
                    <X className="w-3 h-3" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
