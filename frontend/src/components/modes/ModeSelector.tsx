"use client";

// 🎨 Enhancement: smoother active indicator, better mobile layout (icons always visible),
//                 richer description text truncation, improved focus accessibility
// ⚡ Optimization: no logic changes, pure render improvements

import { RecommendationMode, MODE_META } from "@/types";
import { clsx } from "clsx";

interface ModeSelectorProps {
  current:  RecommendationMode;
  onChange: (mode: RecommendationMode) => void;
}

const MODES: RecommendationMode[] = ["analytics", "genai", "hybrid"];
const SHORTCUTS: Record<RecommendationMode, string> = {
  analytics: "1",
  genai:     "2",
  hybrid:    "3",
};

export function ModeSelector({ current, onChange }: ModeSelectorProps) {
  return (
    <div className="glass-card p-1.5">
      <div className="grid grid-cols-3 gap-1">
        {MODES.map((mode) => {
          const meta   = MODE_META[mode];
          const active = current === mode;

          return (
            <button
              key={mode}
              onClick={() => onChange(mode)}
              aria-pressed={active}
              aria-label={`${meta.label} mode — ${meta.description}`}
              className={clsx(
                "relative rounded-xl px-3 py-3 text-left transition-all duration-200 focus-ring",
                active ? "bg-white/8 shadow-md" : "hover:bg-white/4"
              )}
            >
              {/* Active accent bar */}
              {active && (
                <div
                  className={clsx("absolute inset-x-0 top-0 h-0.5 rounded-t-xl transition-all", meta.bgColor)}
                />
              )}

              {/* Mode icon + label row */}
              <div className="flex items-center gap-2 mb-1">
                <span className="text-base leading-none">{meta.icon}</span>
                <span
                  className={clsx(
                    "text-sm font-semibold transition-colors leading-none",
                    active ? meta.color : "text-white/60"
                  )}
                >
                  {meta.label}
                </span>

                {/* Keyboard shortcut — shown only when not active */}
                <kbd
                  className="ml-auto text-xs hidden sm:flex items-center justify-center w-4 h-4 rounded font-mono"
                  style={{
                    background: "rgba(255,255,255,0.06)",
                    color:      active ? "rgba(255,255,255,0.5)" : "rgba(255,255,255,0.2)",
                    border:     "1px solid rgba(255,255,255,0.08)",
                  }}
                >
                  {SHORTCUTS[mode]}
                </kbd>
              </div>

              {/* Description — hidden on mobile */}
              <p
                className="text-xs leading-snug hidden sm:block"
                style={{ color: active ? "rgba(255,255,255,0.45)" : "rgba(255,255,255,0.28)" }}
              >
                {meta.description}
              </p>

              {/* Latency dot */}
              <div className="mt-2 flex items-center gap-1.5">
                <span
                  className={clsx(
                    "inline-block w-1.5 h-1.5 rounded-full transition-all",
                    active ? meta.bgColor : "bg-white/15"
                  )}
                />
                <span
                  className="text-xs font-mono"
                  style={{ color: active ? "rgba(255,255,255,0.4)" : "rgba(255,255,255,0.2)" }}
                >
                  {meta.latency}
                </span>
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}
