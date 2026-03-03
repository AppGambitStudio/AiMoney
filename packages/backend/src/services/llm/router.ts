import { openrouter } from "./client.js";
import { env } from "../../config/env.js";
import type { LlmTask, LlmResponse } from "@aimoney/shared";
import { logger } from "../../middleware/logger.js";

export async function callLlm(
  task: LlmTask,
  systemPrompt: string,
  userMessage: string,
  overrides?: { maxTokens?: number; temperature?: number; reasoningEffort?: string },
): Promise<LlmResponse> {
  const model = env.OPENROUTER_MODEL;
  const maxTokens = overrides?.maxTokens ?? 16384;
  const temperature = overrides?.temperature ?? 0.3;
  const reasoningEffort = overrides?.reasoningEffort ?? env.OPENROUTER_REASONING_EFFORT;

  logger.debug({ task, model, maxTokens, reasoningEffort }, "LLM request");

  const requestBody: any = {
    model,
    messages: [
      { role: "system", content: systemPrompt },
      { role: "user", content: userMessage },
    ],
    max_tokens: maxTokens,
    temperature,
  };

  // Configure reasoning budget for thinking models
  if (reasoningEffort) {
    requestBody.reasoning = { effort: reasoningEffort };
  }

  const response = await openrouter.chat.completions.create(requestBody);

  const msg = response.choices[0]?.message;
  // Reasoning models may return content in a 'reasoning' field instead of 'content'
  let content = msg?.content ?? "";
  const reasoning = (msg as any)?.reasoning as string | undefined;

  if (!content && reasoning) {
    // Try to extract JSON from reasoning field — use greedy match for full block
    const jsonMatch = reasoning.match(/```json\s*\n([\s\S]+)\n```/);
    if (jsonMatch) {
      content = jsonMatch[1];
      logger.debug({ extractedLength: content.length }, "Extracted content from reasoning code block");
    } else {
      // Try to find raw JSON object/array in reasoning
      const objStart = reasoning.indexOf("{");
      const objEnd = reasoning.lastIndexOf("}");
      if (objStart !== -1 && objEnd > objStart) {
        content = reasoning.slice(objStart, objEnd + 1);
        logger.debug({ extractedLength: content.length }, "Extracted JSON object from reasoning");
      }
    }
  }
  logger.info({ task, contentLength: content.length, hasReasoning: !!reasoning, reasoningLength: reasoning?.length ?? 0 }, "LLM response");
  const usage = response.usage;

  logger.debug(
    {
      task,
      model,
      tokens: usage?.total_tokens,
    },
    "LLM response received",
  );

  return {
    content,
    model,
    usage: usage
      ? {
        promptTokens: usage.prompt_tokens,
        completionTokens: usage.completion_tokens,
        totalTokens: usage.total_tokens,
      }
      : undefined,
  };
}
