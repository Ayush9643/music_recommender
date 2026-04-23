/** @type {import('next').NextConfig} */

const API_ORIGIN =
  process.env.NEXT_PUBLIC_API_URL ||
  process.env.BACKEND_URL ||
  "http://music_backend:8000";

const nextConfig = {
  reactStrictMode: true,

  async rewrites() {
    return [
      {
        source:      "/api/:path*",
        destination: `${API_ORIGIN}/api/:path*`,
      },
    ];
  },

  // FIX S5: Add security headers to every response.
  // Previously there were no HTTP security headers at all, leaving the app
  // open to clickjacking, MIME-sniffing, and information leakage.
  async headers() {
    return [
      {
        source: "/(.*)",
        headers: [
          // Prevent page from being framed — stops clickjacking
          { key: "X-Frame-Options",        value: "DENY" },
          // Prevent MIME type sniffing
          { key: "X-Content-Type-Options", value: "nosniff" },
          // Disable legacy XSS auditor (modern browsers ignore; older ones benefit)
          { key: "X-XSS-Protection",       value: "1; mode=block" },
          // Limit referrer information to same-origin
          { key: "Referrer-Policy",         value: "strict-origin-when-cross-origin" },
          // Restrict powerful features — no camera/mic/geolocation needed
          {
            key:   "Permissions-Policy",
            value: "camera=(), microphone=(), geolocation=()",
          },
        ],
      },
    ];
  },
};

module.exports = nextConfig;
