// ✅ FIX: Query key now includes a token fingerprint so each user gets their
//         own cached results — prevents user A's recommendations showing for user B.
// ✅ FIX: On login/logout the token changes → cache keys differ → fresh fetch.

import { useQuery } from "@tanstack/react-query";
import { recommendApi } from "@/lib/api";
import type { RecommendationMode, RecommendationResponse } from "@/types";

/** Returns a short fingerprint of the current auth token (first 8 chars). */
function tokenKey(): string {
  if (typeof window === "undefined") return "ssr";
  const token = localStorage.getItem("access_token");
  if (!token) return "anon";
  return token.slice(0, 8);
}

export function useRecommendations(mode: RecommendationMode, queryText?: string) {
  return useQuery<RecommendationResponse>({
    // ✅ FIX: tokenKey() scopes cache per-user
    queryKey: ["recommendations", tokenKey(), mode, queryText],
    queryFn: async () => {
      const res = await recommendApi.get(mode, 10, queryText || undefined);
      return res.data;
    },
    staleTime: mode === "analytics" ? 30_000 : 60_000,
    retry: 1,
    enabled: true,
  });
}

export function useAllModes(queryText?: string) {
  const tk = tokenKey();

  const analytics = useQuery<RecommendationResponse>({
    queryKey: ["recommendations", tk, "analytics"],
    queryFn: async () => (await recommendApi.get("analytics", 10)).data,
    staleTime: 30_000,
  });

  const genai = useQuery<RecommendationResponse>({
    queryKey: ["recommendations", tk, "genai", queryText],
    queryFn: async () => (await recommendApi.get("genai", 10, queryText)).data,
    staleTime: 60_000,
  });

  const hybrid = useQuery<RecommendationResponse>({
    queryKey: ["recommendations", tk, "hybrid", queryText],
    queryFn: async () => (await recommendApi.get("hybrid", 10, queryText)).data,
    staleTime: 60_000,
  });

  return { analytics, genai, hybrid };
}
