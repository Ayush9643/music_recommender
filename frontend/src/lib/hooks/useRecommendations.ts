/**
 * FIX F1: useRecommendations now only fires when the user is authenticated.
 *
 * Previously `enabled: true` caused the hook to call GET /recommendations
 * immediately on every page load — including before the auth check completed.
 * This triggered a 401 → interceptor called /refresh (no cookie) → 401 again,
 * polluting the console and briefly showing an error state before redirect.
 *
 * Fix: derive `isAuthenticated` from the /auth/me query inside the same
 * `useRecommendationScope` hook that already fetches it, then pass it as
 * the `enabled` flag. Recommendations only fetch once the user is confirmed.
 */
import { useEffect, useRef } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { authApi } from "@/lib/api";
import { recommendApi } from "@/lib/api";
import type { RecommendationMode, RecommendationResponse } from "@/types";

function useRecommendationScope() {
  const queryClient = useQueryClient();
  const prevScopeRef = useRef<string | null>(null);

  const { data: me } = useQuery<{ id: number }>({
    queryKey: ["auth", "me"],
    queryFn: async () => (await authApi.me()).data,
    staleTime: 60_000,
    retry: 0,
  });

  const isAuthenticated = me?.id != null;
  const scope = isAuthenticated ? `user:${me!.id}` : "user:anonymous";

  useEffect(() => {
    const onAuthChanged = () => {
      queryClient.invalidateQueries({ queryKey: ["auth", "me"] });
    };
    window.addEventListener("auth-changed", onAuthChanged);
    return () => window.removeEventListener("auth-changed", onAuthChanged);
  }, [queryClient]);

  useEffect(() => {
    if (prevScopeRef.current && prevScopeRef.current !== scope) {
      queryClient.removeQueries({ queryKey: ["recommendations"] });
    }
    prevScopeRef.current = scope;
  }, [scope, queryClient]);

  return { scope, isAuthenticated };
}

export function useRecommendations(mode: RecommendationMode, queryText?: string) {
  const { scope, isAuthenticated } = useRecommendationScope();

  return useQuery<RecommendationResponse>({
    queryKey: ["recommendations", scope, mode, queryText],
    queryFn: async () => {
      const res = await recommendApi.get(mode, 10, queryText || undefined);
      return res.data;
    },
    staleTime: mode === "analytics" ? 30_000 : 60_000,
    retry: 1,
    // FIX F1: Only fetch when the user is confirmed authenticated.
    // Prevents 401 → /refresh → 401 noise on every page load for guests.
    enabled: isAuthenticated,
  });
}

export function useAllModes(queryText?: string) {
  const { scope, isAuthenticated } = useRecommendationScope();

  const analytics = useQuery<RecommendationResponse>({
    queryKey: ["recommendations", scope, "analytics"],
    queryFn: async () => (await recommendApi.get("analytics", 10)).data,
    staleTime: 30_000,
    enabled: isAuthenticated,
  });

  const genai = useQuery<RecommendationResponse>({
    queryKey: ["recommendations", scope, "genai", queryText],
    queryFn: async () => (await recommendApi.get("genai", 10, queryText)).data,
    staleTime: 60_000,
    enabled: isAuthenticated,
  });

  const hybrid = useQuery<RecommendationResponse>({
    queryKey: ["recommendations", scope, "hybrid", queryText],
    queryFn: async () => (await recommendApi.get("hybrid", 10, queryText)).data,
    staleTime: 60_000,
    enabled: isAuthenticated,
  });

  return { analytics, genai, hybrid };
}
