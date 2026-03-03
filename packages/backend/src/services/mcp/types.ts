import type { McpToolResult } from "@aimoney/shared";

export function extractTextContent(result: McpToolResult): string {
  const textContent = result.content.find((c) => c.type === "text");
  return textContent?.text ?? "";
}

export function parseJsonContent<T>(result: McpToolResult): T | null {
  const text = extractTextContent(result);
  if (!text) return null;

  try {
    return JSON.parse(text) as T;
  } catch {
    // Some MCP tools return formatted text, not JSON
    return null;
  }
}
