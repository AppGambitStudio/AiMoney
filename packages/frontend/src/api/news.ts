import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { apiGet, apiPost } from "./client";
import type { NewsArticle, PersonalizedInsight } from "@aimoney/shared";

export function useNewsFeed(limit: number = 20) {
  return useQuery({
    queryKey: ["news", limit],
    queryFn: () => apiGet<NewsArticle[]>(`/news?limit=${limit}`),
    refetchInterval: 5 * 60 * 1000,
  });
}

export function useNewsImpact(asset: string) {
  return useQuery({
    queryKey: ["news", "impact", asset],
    queryFn: () => apiGet<NewsArticle[]>(`/news/impact/${asset}`),
    enabled: !!asset,
  });
}

export function useNewsAnalyze() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: () =>
      apiPost<{ fetched: number; analyzed: number; message: string }>("/news/analyze"),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["news"] });
    },
  });
}

interface InsightsResponse {
  insights: PersonalizedInsight | null;
  status: string; // "none" | "generating" | "ready" | "failed"
}

/** Poll for latest insights — refetches every 10s while generating */
export function usePersonalizedInsights(investorId: string | undefined) {
  return useQuery({
    queryKey: ["insights", investorId],
    queryFn: () => apiGet<InsightsResponse>(`/news/insights/${investorId}`),
    enabled: !!investorId,
    refetchInterval: (query) => {
      const status = query.state.data?.data?.status;
      // Poll every 10s while generating, stop once ready/failed/none
      return status === "generating" ? 10_000 : false;
    },
  });
}

/** Trigger insights generation (returns immediately, then poll via usePersonalizedInsights) */
export function useGenerateInsights(investorId: string | undefined) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: () => apiPost<{ id: string; status: string }>(`/news/insights/${investorId}`),
    onSuccess: () => {
      // Start polling by invalidating the query
      queryClient.invalidateQueries({ queryKey: ["insights", investorId] });
    },
  });
}
