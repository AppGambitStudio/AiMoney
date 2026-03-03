import { logger } from "../../middleware/logger.js";

export function parseLlmJson(content: string): any | null {
  let text = content.trim();

  // Strip markdown code fences (with possible leading whitespace)
  text = text.replace(/^\s*```(?:json)?\s*\n?/i, "").replace(/\n?\s*```\s*$/i, "").trim();

  // Find JSON object boundaries
  const objStart = text.indexOf("{");
  const objEnd = text.lastIndexOf("}");
  if (objStart !== -1 && objEnd > objStart) {
    text = text.slice(objStart, objEnd + 1);
  }

  try {
    return JSON.parse(text);
  } catch (e) {
    // If truncated JSON, try to repair by closing open brackets/braces
    logger.warn({ raw: text.slice(0, 300), tail: text.slice(-100), len: text.length }, "Failed to parse LLM JSON, attempting repair");
    try {
      let repaired = text;
      // Remove trailing incomplete key-value or string
      repaired = repaired.replace(/,\s*"[^"]*"?\s*:?\s*"?[^"]*$/, "");
      // Count open/close braces/brackets
      const openBraces = (repaired.match(/{/g) || []).length;
      const closeBraces = (repaired.match(/}/g) || []).length;
      const openBrackets = (repaired.match(/\[/g) || []).length;
      const closeBrackets = (repaired.match(/]/g) || []).length;
      // Add missing closers
      repaired += "]".repeat(Math.max(0, openBrackets - closeBrackets));
      repaired += "}".repeat(Math.max(0, openBraces - closeBraces));
      const parsed = JSON.parse(repaired);
      logger.info("Successfully repaired truncated JSON");
      return parsed;
    } catch {
      logger.warn("JSON repair also failed");
      return null;
    }
  }
}
