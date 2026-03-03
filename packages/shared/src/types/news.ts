export type NewsSentiment = "positive" | "negative" | "neutral";
export type NewsImpactLevel = "high" | "medium" | "low";
export type NewsCategory = "domestic" | "international" | "sector" | "macro";
export type ImpactTimeframe = "short" | "medium";

export interface DecisionFactor {
  factor: string;
  impact: NewsSentiment;
  affectedAssets: string[];
  timeframe: ImpactTimeframe;
  reasoning: string;
  actionHint: string;
}

export interface NewsArticle {
  id: string;
  title: string;
  source: string;
  url?: string;
  publishedAt: string;
  category?: NewsCategory;
  summary?: string;
  sentiment?: NewsSentiment;
  impactLevel?: NewsImpactLevel;
  affectedAssets?: string[];
  decisionFactors?: DecisionFactor[];
  analyzedAt?: string;
}

export interface PersonalizedInsight {
  dos: { action: string; reasoning: string; relatedNews?: string }[];
  donts: { action: string; reasoning: string; relatedNews?: string }[];
  summary: string;
  generatedAt: string;
}
