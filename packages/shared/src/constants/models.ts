import type { LlmModelConfig, LlmTask } from "../types/llm.js";

export const MODELS: Record<string, LlmModelConfig> = {
  kimi_k25: {
    id: "moonshotai/kimi-k2.5",
    name: "Kimi K2.5",
    provider: "openrouter",
    costPer1MInput: 0.5,
    costPer1MOutput: 2.8,
    maxTokens: 8192,
    temperature: 0.4,
  },
  haiku_45: {
    id: "anthropic/claude-haiku-4-5-20251001",
    name: "Claude Haiku 4.5",
    provider: "openrouter",
    costPer1MInput: 0.8,
    costPer1MOutput: 4.0,
    maxTokens: 4096,
    temperature: 0.1,
  },
};

export const TASK_MODEL_MAP: Record<LlmTask, keyof typeof MODELS> = {
  deep_analysis: "kimi_k25",
  rebalance_recommendation: "kimi_k25",
  goal_progress: "kimi_k25",
  classification: "haiku_45",
  alert_check: "haiku_45",
  daily_summary: "haiku_45",
  news_analysis: "haiku_45",
  personalized_insights: "kimi_k25",
};
