import { useMemo } from "react";
import { usePortfolioCurrent, usePortfolioDrift } from "../api/portfolio";
import type { AssetClass } from "@aimoney/shared";

interface AllocationItem {
  assetClass: AssetClass;
  value: number;
  pct: number;
}

/**
 * Composite hook that aggregates portfolio data for the dashboard.
 * Combines current snapshot, holdings, and drift into a single hook.
 */
export function usePortfolio(investorId: string | undefined) {
  const {
    data: portfolioData,
    isLoading: portfolioLoading,
    error: portfolioError,
  } = usePortfolioCurrent(investorId);

  const {
    data: driftData,
    isLoading: driftLoading,
    error: driftError,
  } = usePortfolioDrift(investorId);

  const snapshot = portfolioData?.data?.snapshot;
  const holdings = portfolioData?.data?.holdings ?? [];
  const drift = driftData?.data ?? [];

  const allocation: AllocationItem[] = useMemo(() => {
    if (!snapshot?.allocationBreakdown) return [];
    return Object.entries(snapshot.allocationBreakdown).map(
      ([assetClass, data]: [string, { value: number; pct: number }]) => ({
        assetClass: assetClass as AssetClass,
        value: data.value ?? 0,
        pct: data.pct ?? 0,
      }),
    );
  }, [snapshot?.allocationBreakdown]);

  return {
    snapshot,
    holdings,
    drift,
    allocation,
    isLoading: portfolioLoading || driftLoading,
    error: portfolioError ?? driftError,
    hasData: !!snapshot,
  };
}
