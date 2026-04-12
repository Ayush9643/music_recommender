import axios from "axios";
import type { RecommendationMode, RecommendationResponse, PlayEvent } from "@/types";

const api = axios.create({
  baseURL: process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000",
  timeout: 180000,
});

api.interceptors.request.use((config) => {
  if (typeof window !== "undefined") {
    const token = localStorage.getItem("access_token");
    if (token) config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

// ── Auth ─────────────────────────────────────────────────────────
export const authApi = {
  register: (data: { username: string; email: string; password: string }) =>
    api.post("/api/v1/auth/register", data),
  login: (username: string, password: string) => {
    const form = new URLSearchParams();
    form.append("username", username);
    form.append("password", password);
    return api.post("/api/v1/auth/login", form, {
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
    });
  },
};

// ── Recommendations ──────────────────────────────────────────────
export const recommendApi = {
  get: (mode: RecommendationMode, count = 10, queryText?: string): Promise<{ data: RecommendationResponse }> => {
    const params: Record<string, any> = { mode, count };
    if (queryText) params.query_text = queryText;
    return api.get("/api/v1/recommendations", { params });
  },

  logPlay: (event: PlayEvent) =>
    api.post("/api/v1/recommendations/play", event),

  toggleLike: (songId: number, liked: boolean) =>
    api.post(`/api/v1/recommendations/liked`, null, {
      params: { song_id: songId, liked },
    }),

  getModes: () => api.get("/api/v1/recommendations/modes"),
};

// ── Library ───────────────────────────────────────────────────────
export const libraryApi = {
  // Liked songs
  getLikedSongs: () =>
    api.get("/api/v1/library/liked"),

  // Song detail
  getSongDetail: (songId: number) =>
    api.get(`/api/v1/library/songs/${songId}`),

  // Artist profile
  getArtistProfile: (artistId: number) =>
    api.get(`/api/v1/library/artists/${artistId}`),

  // Album info
  getAlbumInfo: (albumId: number) =>
    api.get(`/api/v1/library/albums/${albumId}`),

  // Playlists
  getPlaylists: () =>
    api.get("/api/v1/library/playlists"),

  createPlaylist: (name: string, isPublic = false) =>
    api.post("/api/v1/library/playlists", { name, is_public: isPublic }),

  getPlaylist: (playlistId: number) =>
    api.get(`/api/v1/library/playlists/${playlistId}`),

  // FIX: New PATCH endpoint for renaming / toggling public-private
  // Previously there was no way to change a playlist after creation.
  updatePlaylist: (playlistId: number, data: { name?: string; is_public?: boolean }) =>
    api.patch(`/api/v1/library/playlists/${playlistId}`, data),

  addSongToPlaylist: (playlistId: number, songId: number) =>
    api.post(`/api/v1/library/playlists/${playlistId}/songs`, { song_id: songId }),

  removeSongFromPlaylist: (playlistId: number, songId: number) =>
    api.delete(`/api/v1/library/playlists/${playlistId}/songs/${songId}`),

  deletePlaylist: (playlistId: number) =>
    api.delete(`/api/v1/library/playlists/${playlistId}`),

  // Public playlist discovery
  searchPublicPlaylists: (q: string) =>
    api.get("/api/v1/library/playlists/search/public", { params: { q } }),
};

// ── Onboarding ───────────────────────────────────────────────────
export const onboardingApi = {
  getStatus: () => api.get("/api/v1/onboarding/status"),
  submitVibeCheck: (data: { genres: string[]; energy: string; liked_song_ids: string[] }) =>
    api.post("/api/v1/onboarding/vibe-check", data),
};

// ── Health ───────────────────────────────────────────────────────
export const healthApi = {
  check: () => api.get("/api/v1/health"),
};

export default api;
