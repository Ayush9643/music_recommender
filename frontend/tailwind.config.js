/** @type {import('tailwindcss').Config} */
module.exports = {
  content: [
    "./src/pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        // Analytics Mode — Blue palette
        analytics: {
          50:  "#eff6ff",
          500: "#3b82f6",
          600: "#2563eb",
          700: "#1d4ed8",
        },
        // GenAI Mode — Purple palette
        genai: {
          50:  "#faf5ff",
          500: "#a855f7",
          600: "#9333ea",
          700: "#7e22ce",
        },
        // Hybrid Mode — Emerald palette
        hybrid: {
          50:  "#ecfdf5",
          500: "#10b981",
          600: "#059669",
          700: "#047857",
        },
        // App chrome
        surface: "#0f0f1a",
        card:    "#1a1a2e",
        border:  "#2a2a3e",
      },
      animation: {
        "pulse-slow": "pulse 3s cubic-bezier(0.4, 0, 0.6, 1) infinite",
        "spin-slow":  "spin 4s linear infinite",
      },
    },
  },
  plugins: [],
};
