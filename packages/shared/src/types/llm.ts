export const LLM_TASKS = [
  "deep_analysis",
  "classification",
  "alert_check",
  "daily_summary",
  "news_analysis",
  "rebalance_recommendation",
  "goal_progress",
  "personalized_insights",
] as const;
export type LlmTask = (typeof LLM_TASKS)[number];

export interface LlmModelConfig {
  id: string;
  name: string;
  provider: string;
  costPer1MInput: number;
  costPer1MOutput: number;
  maxTokens: number;
  temperature: number;
}

export interface LlmRequest {
  task: LlmTask;
  systemPrompt: string;
  userMessage: string;
  maxTokens?: number;
  temperature?: number;
}

export interface LlmResponse {
  content: string;
  model: string;
  usage?: {
    promptTokens: number;
    completionTokens: number;
    totalTokens: number;
  };
}
