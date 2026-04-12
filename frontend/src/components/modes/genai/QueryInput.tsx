"use client";

// ✅ FIX: Placeholder text and examples updated to reflect VIBE-based search
//         (not keyword search). Users now understand they should type a mood/
//         feeling rather than a song name.
// ✅ FIX: Vibe chips replace the old genre chips — they describe emotional
//         states and activities rather than literal genres.

import { useState, useCallback } from "react";
import { Search, Sparkles, X } from "lucide-react";
import { RecommendationMode, MODE_META } from "@/types";
import { clsx } from "clsx";

interface QueryInputProps {
  value:    string;
  onChange: (v: string) => void;
  onSearch: () => void;
  mode:     RecommendationMode;
}

// Vibe suggestions — reflect emotional states / activities, not keywords
const VIBE_SUGGESTIONS = [
  { label: "Late night drive 🌙",  query: "late night drive" },
  { label: "Morning energy ☀️",   query: "morning energy wake up" },
  { label: "Deep focus 🎯",        query: "deep focus study" },
  { label: "Sad and healing 💙",   query: "sad healing heartbreak" },
  { label: "Party mode 🎉",        query: "party dance turn up" },
  { label: "Chill Sunday 🛋️",     query: "chill relax Sunday" },
  { label: "Gym beast 💪",         query: "workout gym energy" },
  { label: "Heartbreak 💔",        query: "heartbreak sad love" },
  { label: "Confident boss 👑",    query: "confident powerful" },
  { label: "Rainy day ☔",         query: "rainy day melancholy" },
  { label: "Bollywood vibes 🎬",   query: "bollywood hindi" },
  { label: "Classic rock 🎸",      query: "classic rock guitar" },
  { label: "Smooth jazz 🎷",       query: "smooth jazz chill" },
  { label: "Summer beach 🏖️",     query: "summer beach tropical" },
  { label: "Lo-fi study 📚",       query: "lo-fi study beats" },
];

export function QueryInput({ value, onChange, onSearch, mode }: QueryInputProps) {
  const [focused, setFocused] = useState(false);
  const meta     = MODE_META[mode];
  const accentVar = mode === "genai" ? "--genai" : "--hybrid";

  const handleKey = (e: React.KeyboardEvent) => {
    if (e.key === "Enter") onSearch();
  };

  const applyVibe = useCallback((query: string) => {
    onChange(query);
    setTimeout(onSearch, 50);
  }, [onChange, onSearch]);

  const clear = () => { onChange(""); };

  return (
    <div className="space-y-2.5">
      {/* Search box */}
      <div
        className="relative flex items-center rounded-xl transition-all duration-200"
        style={{
          background: "rgba(255,255,255,0.05)",
          border: `1px solid ${focused
            ? `rgba(var(--${accentVar}-rgb, 168,85,247), 0.4)`
            : "rgba(255,255,255,0.1)"}`,
          boxShadow: focused
            ? `0 0 0 3px rgba(168,85,247,0.08)`
            : "none",
        }}
      >
        <Search className="absolute left-3.5 w-4 h-4 text-white/25 flex-shrink-0" />

        <input
          type="text"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onKeyDown={handleKey}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          placeholder='Describe a mood or vibe… e.g. "late night sad drive" or "happy morning workout"'
          className="flex-1 bg-transparent pl-10 pr-16 py-3 text-sm text-white placeholder-white/20 outline-none"
        />

        <div className="absolute right-2 flex items-center gap-1">
          {value && (
            <button
              onClick={clear}
              className="p-1.5 rounded-lg text-white/20 hover:text-white/60 transition-colors"
              title="Clear"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
          <button
            onClick={onSearch}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-all"
            style={{
              background: value
                ? `linear-gradient(135deg, var(${accentVar}), rgba(168,85,247,0.7))`
                : "rgba(255,255,255,0.08)",
              color: value ? "white" : "rgba(255,255,255,0.4)",
            }}
          >
            <Sparkles className="w-3 h-3" />
            Search
          </button>
        </div>
      </div>

      {/* ✅ FIX: Vibe chips — convey emotional states, not genres */}
      <div className="flex flex-wrap gap-1.5">
        {VIBE_SUGGESTIONS.map((vibe) => (
          <button
            key={vibe.query}
            onClick={() => applyVibe(vibe.query)}
            className={clsx(
              "px-2.5 py-1 rounded-full text-xs transition-all",
              value === vibe.query
                ? "text-white font-medium"
                : "text-white/40 hover:text-white/70"
            )}
            style={{
              background: value === vibe.query
                ? "rgba(168,85,247,0.2)"
                : "rgba(255,255,255,0.05)",
              border: `1px solid ${value === vibe.query
                ? "rgba(168,85,247,0.4)"
                : "rgba(255,255,255,0.08)"}`,
            }}
          >
            {vibe.label}
          </button>
        ))}
      </div>

      {/* Context hint */}
      {mode === "genai" && !value && (
        <p className="text-xs text-white/25 px-0.5">
          💡 Describe how you feel or what you're doing — the AI translates your vibe into music
        </p>
      )}
      {mode === "hybrid" && !value && (
        <p className="text-xs text-white/25 px-0.5">
          💡 Hybrid blends your listening history with a vibe search for the best of both worlds
        </p>
      )}
    </div>
  );
}
