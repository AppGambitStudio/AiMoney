export const ASSET_CLASSES = ["mutual_fund", "value_stock", "gold", "silver"] as const;
export type AssetClass = (typeof ASSET_CLASSES)[number];

export const MF_CATEGORIES = [
  "large_cap",
  "mid_cap",
  "small_cap",
  "flexi_cap",
  "index_fund",
  "elss",
  "debt",
  "liquid",
  "hybrid",
  "gold_fund",
  "other",
] as const;
export type MfCategory = (typeof MF_CATEGORIES)[number];

export const BROKERS = ["zerodha", "groww"] as const;
export type Broker = (typeof BROKERS)[number];

export interface UnifiedHolding {
  broker: Broker;
  instrumentToken?: string;
  exchange?: string;
  tradingSymbol: string;
  instrumentName: string;
  assetClass: AssetClass;
  mfCategory?: MfCategory;
  quantity: number;
  avgPrice: number;
  currentPrice?: number;
  currentValue?: number;
  investedValue: number;
  pnl?: number;
  pnlPct?: number;
  dayChange?: number;
  dayChangePct?: number;
}

export interface AllocationBreakdown {
  assetClass: AssetClass;
  value: number;
  pct: number;
  holdingCount: number;
}

export interface DriftReport {
  assetClass: AssetClass;
  targetPct: number;
  actualPct: number;
  driftPct: number;
  isOverweight: boolean;
  isCritical: boolean;
}

// Portfolio history (chart data)
export interface PortfolioHistoryPoint {
  date: string;
  totalValue: number;
  totalInvested: number;
  totalPnl: number;
  totalPnlPct: number;
  dayChange?: number;
  xirr?: number;
}

export type HistoryRange = "1m" | "3m" | "6m" | "1y" | "all";

// Goal progress tracking
export interface GoalProgressItem {
  name: string;
  targetAmount: number;
  targetYear: number;
  priority: "critical" | "important" | "aspirational";
  currentAllocation: number;
  progressPct: number;
  monthsRemaining: number;
  requiredMonthlySip: number;
  projectedValue: number;
  onTrack: boolean;
  shortfallOrSurplus: number;
}

// Rebalancing advisor
export interface RebalanceAction {
  assetClass: AssetClass;
  action: "increase_sip" | "decrease_sip" | "lumpsum_buy" | "partial_sell" | "hold";
  reason: string;
  suggestedAmount?: number;
}

export interface RebalanceLlmAdvice {
  summary: string;
  actionPlan: {
    assetClass: string;
    action: string;
    amount?: number;
    reasoning: string;
    taxImplication?: string;
    urgency: "immediate" | "next_month" | "monitor";
  }[];
  marketContext: string;
  nextReviewDate: string;
}

// Instrument historical candle data
export interface InstrumentCandle {
  date: string;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
}

export interface RebalanceRecommendation {
  actions: RebalanceAction[] | null;
  llmAdvice: RebalanceLlmAdvice | null;
  status: string;
  error?: string;
  createdAt?: string;
}
