import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { apiGet, apiPost } from "./client";
import type { DriftReport, UnifiedHolding, PortfolioHistoryPoint, HistoryRange, GoalProgressItem, RebalanceRecommendation, RebalanceAction, InstrumentCandle } from "@aimoney/shared";

export interface PortfolioSnapshot {
  id: string;
  investorId: string;
  snapshotDate: string;
  totalValue: number;
  totalInvested: number;
  totalPnl: number;
  totalPnlPct: number;
  dayChange?: number;
  dayChangePct?: number;
  allocationBreakdown: Record<string, { value: number; pct: number; holdingCount: number }>;
  driftReport?: Record<string, { targetPct: number; actualPct: number; driftPct: number; isOverweight: boolean; isCritical: boolean }>;
  xirr?: number;
}

interface PortfolioCurrentResponse {
  snapshot: PortfolioSnapshot;
  holdings: (UnifiedHolding & { id: string })[];
}

interface PortfolioSyncResponse {
  snapshotId: string;
  totalValue: number;
  totalInvested: number;
  totalPnl: number;
  holdingsCount: number;
  syncedAt: string;
}

export function usePortfolioCurrent(investorId: string | undefined) {
  return useQuery({
    queryKey: ["portfolio", "current", investorId],
    queryFn: () => apiGet<PortfolioCurrentResponse>(`/portfolio/${investorId}/current`),
    enabled: !!investorId,
  });
}

export function usePortfolioHoldings(investorId: string | undefined) {
  return useQuery({
    queryKey: ["portfolio", "holdings", investorId],
    queryFn: () => apiGet<(UnifiedHolding & { id: string })[]>(`/portfolio/${investorId}/holdings`),
    enabled: !!investorId,
  });
}

export function usePortfolioDrift(investorId: string | undefined) {
  return useQuery({
    queryKey: ["portfolio", "drift", investorId],
    queryFn: () => apiGet<DriftReport[]>(`/portfolio/${investorId}/drift`),
    enabled: !!investorId,
  });
}

export function usePortfolioSync(investorId: string | undefined) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: () => apiPost<PortfolioSyncResponse>(`/portfolio/${investorId}/sync`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["portfolio"] });
    },
  });
}

export function useBrokerStatus() {
  return useQuery({
    queryKey: ["brokers", "status"],
    queryFn: () =>
      apiGet<{
        zerodha: { connected: boolean; authenticated: boolean };
        groww: { connected: boolean; authenticated: boolean };
      }>("/brokers/status"),
    refetchInterval: 10_000, // poll every 10s while auth flow is in progress
  });
}

/** Step 1: Get auth URL (connects MCP transport + calls login tool) */
export function useBrokerAuthUrl(broker: "zerodha" | "groww") {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: () => apiGet<{ authUrl: string; warning?: string; message: string }>(`/brokers/${broker}/auth-url`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["brokers", "status"] });
    },
  });
}

/** Step 2: Verify the session is authenticated after user logs in */
export function useBrokerVerify(broker: "zerodha" | "groww") {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: () => apiPost<{ authenticated: boolean; message: string }>(`/brokers/${broker}/verify`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["brokers", "status"] });
    },
  });
}

export function useBrokerDisconnect(broker: "zerodha" | "groww") {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: () => apiPost<{ message: string }>(`/brokers/${broker}/disconnect`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["brokers", "status"] });
    },
  });
}

export function useSnapshots(investorId: string | undefined, page = 1) {
  return useQuery({
    queryKey: ["snapshots", investorId, page],
    queryFn: () => apiGet<PortfolioSnapshot[]>(`/snapshots/${investorId}?page=${page}`),
    enabled: !!investorId,
  });
}

// Account margins (available cash)
export function useAccountMargins() {
  return useQuery({
    queryKey: ["portfolio", "account", "margins"],
    queryFn: () => apiGet<{ availableCash: number; brokers: { zerodha?: { equity: number; commodity: number; total: number }; groww?: { available: number } } }>("/portfolio/account/margins"),
    staleTime: 2 * 60 * 1000,
    refetchOnWindowFocus: true,
    retry: false,
  });
}

// LTP refresh (lightweight price update)
export function useLtpRefresh(investorId: string | undefined) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => apiPost<{ updated: number; totalValue: number; totalPnl: number }>(`/portfolio/${investorId}/ltp-refresh`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["portfolio"] });
    },
  });
}

// Portfolio history for chart
export function usePortfolioHistory(investorId: string | undefined, range: HistoryRange = "1y") {
  return useQuery({
    queryKey: ["portfolio", "history", investorId, range],
    queryFn: () => apiGet<PortfolioHistoryPoint[]>(`/snapshots/${investorId}/history?range=${range}`),
    enabled: !!investorId,
    staleTime: 5 * 60 * 1000,
  });
}

// Goal progress
export function useGoalProgress(investorId: string | undefined) {
  return useQuery({
    queryKey: ["portfolio", "goals", investorId],
    queryFn: () => apiGet<{ goals: GoalProgressItem[]; assumedGrowthRate: number; portfolioValue: number }>(`/portfolio/${investorId}/goals`),
    enabled: !!investorId,
  });
}

// Rebalance recommendation (polls while generating)
export function useRebalanceRecommendation(investorId: string | undefined) {
  return useQuery({
    queryKey: ["portfolio", "rebalance", investorId],
    queryFn: () => apiGet<RebalanceRecommendation>(`/portfolio/${investorId}/rebalance`),
    enabled: !!investorId,
    refetchInterval: (query) => {
      const status = query.state.data?.data?.status;
      return status === "generating" ? 8_000 : false;
    },
  });
}

// Trigger rebalance generation
export function useGenerateRebalance(investorId: string | undefined) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => apiPost<{ id: string; status: string; actions: RebalanceAction[] }>(`/portfolio/${investorId}/rebalance`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["portfolio", "rebalance", investorId] });
    },
  });
}

// Instrument historical data (price chart)
export function useInstrumentHistory(token: string | null, from: string, to: string) {
  return useQuery({
    queryKey: ["instrument", "history", token, from, to],
    queryFn: () => apiGet<InstrumentCandle[]>(`/portfolio/instruments/${token}/history?from=${from}&to=${to}`),
    enabled: !!token,
    staleTime: 10 * 60 * 1000,
  });
}
