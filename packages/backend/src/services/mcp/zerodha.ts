import type { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { createMcpClient } from "./client-factory.js";
import { extractTextContent, parseJsonContent } from "./types.js";
import type { McpToolResult } from "@aimoney/shared";
import { logger } from "../../middleware/logger.js";

const ZERODHA_MCP_URL = "https://mcp.kite.trade/mcp";

export class ZerodhaMcpService {
  private client: Client | null = null;
  private transportConnected = false;
  private authenticated = false;

  /** Establish MCP transport (does NOT authenticate) */
  async connect(): Promise<void> {
    if (this.transportConnected && this.client) return;
    this.client = await createMcpClient({
      name: "aimoney-zerodha",
      serverUrl: ZERODHA_MCP_URL,
    });
    this.transportConnected = true;
    this.authenticated = false;
    logger.info("Zerodha MCP transport connected (not yet authenticated)");
  }

  /** Transport connected (may or may not be authenticated) */
  isConnected(): boolean {
    return this.transportConnected && this.client !== null;
  }

  /** Fully authenticated — can call data tools */
  isAuthenticated(): boolean {
    return this.authenticated && this.client !== null;
  }

  /** Verify if the MCP session is authenticated by calling get_profile */
  async verifyAuth(): Promise<boolean> {
    if (!this.client) return false;
    try {
      const result = await this.callTool("get_profile");
      const text = extractTextContent(result);
      // If get_profile returns valid data, the session is authenticated
      if (text && !text.toLowerCase().includes("not logged in") && !text.toLowerCase().includes("login required")) {
        this.authenticated = true;
        logger.info("Zerodha MCP session verified — authenticated");
        return true;
      }
      return false;
    } catch (err) {
      logger.debug({ err }, "Zerodha auth verification failed — user has not logged in yet");
      return false;
    }
  }

  async disconnect(): Promise<void> {
    if (this.client) {
      await this.client.close();
      this.client = null;
      this.transportConnected = false;
      this.authenticated = false;
    }
  }

  private async callTool(name: string, args: Record<string, unknown> = {}): Promise<McpToolResult> {
    if (!this.client) throw new Error("Zerodha MCP not connected. Call connect() first.");
    const result = await this.client.callTool({ name, arguments: args });
    return result as McpToolResult;
  }

  async getLoginUrl(): Promise<{ url: string; warning: string }> {
    const result = await this.callTool("login");
    const raw = extractTextContent(result);

    // The login tool returns an instruction message with the URL embedded.
    // Extract the actual kite.zerodha.com login URL from the response.
    const urlMatch = raw.match(/(https:\/\/kite\.zerodha\.com\/connect\/login\?[^\s)\]]+)/);
    const url = urlMatch ? urlMatch[1] : "";

    const warning =
      "AI systems are unpredictable and non-deterministic. By continuing, you agree to interact with your Zerodha account via AI at your own risk.";

    logger.info({ url: url ? "extracted" : "not_found" }, "Zerodha login URL parsed");
    return { url, warning };
  }

  async getProfile(): Promise<unknown> {
    const result = await this.callTool("get_profile");
    return parseJsonContent(result) ?? extractTextContent(result);
  }

  async getHoldings(): Promise<unknown[]> {
    const result = await this.callTool("get_holdings");
    return parseJsonContent<unknown[]>(result) ?? [];
  }

  async getMfHoldings(): Promise<unknown[]> {
    const result = await this.callTool("get_mf_holdings");
    return parseJsonContent<unknown[]>(result) ?? [];
  }

  async getPositions(): Promise<unknown> {
    const result = await this.callTool("get_positions");
    return parseJsonContent(result) ?? extractTextContent(result);
  }

  async getMargins(): Promise<unknown> {
    const result = await this.callTool("get_margins");
    return parseJsonContent(result) ?? extractTextContent(result);
  }

  async getLtp(instruments: string[]): Promise<Record<string, number>> {
    const result = await this.callTool("get_ltp", {
      instruments: instruments.join(","),
    });
    return parseJsonContent<Record<string, number>>(result) ?? {};
  }

  async getQuotes(instruments: string[]): Promise<unknown> {
    const result = await this.callTool("get_quotes", {
      instruments: instruments.join(","),
    });
    return parseJsonContent(result) ?? extractTextContent(result);
  }

  async getHistoricalData(
    instrumentToken: string,
    from: string,
    to: string,
    interval: string = "day",
  ): Promise<unknown[]> {
    const result = await this.callTool("get_historical_data", {
      instrument_token: instrumentToken,
      from_date: from,
      to_date: to,
      interval,
    });
    return parseJsonContent<unknown[]>(result) ?? [];
  }

  async searchInstruments(query: string): Promise<unknown[]> {
    const result = await this.callTool("search_instruments", { query });
    return parseJsonContent<unknown[]>(result) ?? [];
  }

  async getOrders(): Promise<unknown[]> {
    const result = await this.callTool("get_orders");
    return parseJsonContent<unknown[]>(result) ?? [];
  }

  async getGtts(): Promise<unknown[]> {
    const result = await this.callTool("get_gtts");
    return parseJsonContent<unknown[]>(result) ?? [];
  }

  async placeGttOrder(params: Record<string, unknown>): Promise<unknown> {
    const result = await this.callTool("place_gtt_order", params);
    return parseJsonContent(result) ?? extractTextContent(result);
  }
}

// Singleton instance
export const zerodhaService = new ZerodhaMcpService();
