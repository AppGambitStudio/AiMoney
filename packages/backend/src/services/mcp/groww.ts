import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { SSEClientTransport } from "@modelcontextprotocol/sdk/client/sse.js";
import { extractTextContent, parseJsonContent } from "./types.js";
import type { McpToolResult } from "@aimoney/shared";
import { GrowwOAuthProvider } from "./groww-oauth.js";
import { logger } from "../../middleware/logger.js";

const GROWW_MCP_URL = "https://mcp.groww.in/mcp";

export class GrowwMcpService {
  private client: Client | null = null;
  private transport: StreamableHTTPClientTransport | SSEClientTransport | null = null;
  private transportConnected = false;
  private authenticated = false;
  private availableTools: string[] = [];
  readonly oauthProvider = new GrowwOAuthProvider();

  /**
   * Try to reconnect using cached tokens (called on server startup).
   * Returns true if connected successfully, false if new auth is needed.
   */
  async tryReconnect(): Promise<boolean> {
    if (this.authenticated && this.client) return true;
    if (!this.oauthProvider.hasTokens()) return false;

    logger.info("Groww MCP: attempting reconnect with cached tokens...");
    const url = new URL(GROWW_MCP_URL);

    try {
      this.client = new Client({ name: "aimoney-groww", version: "1.0.0" });
      this.transport = new StreamableHTTPClientTransport(url, {
        authProvider: this.oauthProvider,
      });
      await this.client.connect(this.transport);
    } catch {
      try {
        this.client = new Client({ name: "aimoney-groww", version: "1.0.0" });
        this.transport = new SSEClientTransport(url, {
          authProvider: this.oauthProvider,
        });
        await this.client.connect(this.transport);
      } catch (err) {
        logger.warn({ err }, "Groww MCP: cached tokens expired or invalid");
        this.client = null;
        this.transport = null;
        return false;
      }
    }

    this.transportConnected = true;
    this.authenticated = true;
    await this.discoverTools();
    logger.info("Groww MCP: reconnected with cached tokens");
    return true;
  }

  /**
   * Start the OAuth connection flow.
   *
   * 1. Creates a transport with the OAuth provider
   * 2. The SDK discovers Groww's OAuth endpoints and triggers the auth redirect
   * 3. Returns the authorization URL for the user to visit
   * 4. Starts a callback server on port 52155 to catch the redirect
   * 5. When the user authorizes, finishAuth is called automatically
   */
  async startAuth(): Promise<string> {
    // Try cached tokens first (avoids full OAuth re-auth)
    if (!this.authenticated && this.oauthProvider.hasTokens()) {
      const reconnected = await this.tryReconnect();
      if (reconnected) return "";
    }

    if (this.client) {
      await this.disconnect();
    }

    this.client = new Client({ name: "aimoney-groww", version: "1.0.0" });
    const url = new URL(GROWW_MCP_URL);

    // Start waiting for the auth URL before connecting
    const authUrlPromise = this.oauthProvider.waitForAuthUrl();

    // Try to connect — if tokens exist it succeeds, otherwise triggers OAuth
    try {
      this.transport = new StreamableHTTPClientTransport(url, {
        authProvider: this.oauthProvider,
      });
      await this.client.connect(this.transport);
      this.transportConnected = true;
      this.authenticated = true;
      await this.discoverTools();
      logger.info("Groww MCP connected (existing tokens valid)");
      return "";
    } catch (err: any) {
      const isUnauth = err.constructor?.name === "UnauthorizedError" || err.message?.includes("Unauthorized");

      if (!isUnauth) {
        // Try SSE fallback
        logger.debug("Groww StreamableHTTP failed (non-auth), trying SSE");
        try {
          this.client = new Client({ name: "aimoney-groww", version: "1.0.0" });
          this.transport = new SSEClientTransport(url, {
            authProvider: this.oauthProvider,
          });
          await this.client.connect(this.transport);
          this.transportConnected = true;
          this.authenticated = true;
          await this.discoverTools();
          logger.info("Groww MCP connected via SSE");
          return "";
        } catch (sseErr: any) {
          const isSseUnauth = sseErr.constructor?.name === "UnauthorizedError" || sseErr.message?.includes("Unauthorized");
          if (!isSseUnauth) throw sseErr;
        }
      }

      // OAuth flow triggered — get the auth URL
      logger.debug("Groww MCP: OAuth flow triggered, waiting for auth URL");
      const authUrl = await Promise.race([
        authUrlPromise,
        new Promise<URL>((_, reject) =>
          setTimeout(() => reject(new Error("Timeout waiting for Groww OAuth auth URL")), 15_000),
        ),
      ]);

      // Start callback server and wait for auth code in the background
      this.waitForCallbackAndConnect();

      return authUrl.toString();
    }
  }

  /**
   * Background task: wait for the OAuth callback, then complete the connection.
   */
  private async waitForCallbackAndConnect(): Promise<void> {
    try {
      const code = await this.oauthProvider.startCallbackServer();
      logger.info("Groww OAuth: received authorization code, completing auth...");
      const success = await this.finishAuth(code);
      if (success) {
        logger.info(
          { authenticated: this.authenticated, hasClient: !!this.client, tools: this.availableTools },
          "Groww OAuth: connection fully established",
        );
      } else {
        logger.error("Groww OAuth: finishAuth returned false — authentication failed");
      }
    } catch (err) {
      logger.error({ err }, "Groww OAuth callback/connection failed");
    }
  }

  /**
   * Complete the OAuth flow with the authorization code.
   */
  async finishAuth(authorizationCode: string): Promise<boolean> {
    if (!this.transport) {
      throw new Error("No transport — call startAuth() first");
    }

    try {
      // finishAuth exchanges the code for tokens via the SDK
      logger.info("Groww OAuth: exchanging authorization code for tokens...");
      await (this.transport as any).finishAuth(authorizationCode);
      logger.info({ hasTokens: this.oauthProvider.hasTokens() }, "Groww OAuth: token exchange complete");

      // Reconnect with the new tokens
      const url = new URL(GROWW_MCP_URL);
      this.client = new Client({ name: "aimoney-groww", version: "1.0.0" });

      try {
        this.transport = new StreamableHTTPClientTransport(url, {
          authProvider: this.oauthProvider,
        });
        await this.client.connect(this.transport);
        logger.info("Groww MCP reconnected via StreamableHTTP");
      } catch (httpErr) {
        logger.debug({ err: httpErr }, "Groww StreamableHTTP reconnect failed, trying SSE");
        this.client = new Client({ name: "aimoney-groww", version: "1.0.0" });
        this.transport = new SSEClientTransport(url, {
          authProvider: this.oauthProvider,
        });
        await this.client.connect(this.transport);
        logger.info("Groww MCP reconnected via SSE");
      }

      this.transportConnected = true;
      this.authenticated = true;

      // Discover available tools
      await this.discoverTools();

      logger.info("Groww MCP authenticated via OAuth");
      return true;
    } catch (err) {
      logger.error({ err }, "Groww OAuth finishAuth failed");
      return false;
    }
  }

  /**
   * List available MCP tools and log them for debugging.
   */
  async discoverTools(): Promise<string[]> {
    if (!this.client) return [];
    try {
      const { tools } = await this.client.listTools();
      this.availableTools = tools.map((t) => t.name);
      logger.info({ tools: this.availableTools }, "Groww MCP: available tools");
      return this.availableTools;
    } catch (err) {
      logger.warn({ err }, "Groww MCP: failed to list tools");
      return [];
    }
  }

  getAvailableTools(): string[] {
    return this.availableTools;
  }

  isConnected(): boolean {
    return this.transportConnected && this.client !== null;
  }

  isAuthenticated(): boolean {
    return this.authenticated && this.client !== null;
  }

  async disconnect(): Promise<void> {
    if (this.client) {
      try { await this.client.close(); } catch { /* ignore */ }
      this.client = null;
      this.transport = null;
      this.transportConnected = false;
      this.authenticated = false;
      this.oauthProvider.clear();
    }
  }

  private async callTool(name: string, args: Record<string, unknown> = {}): Promise<McpToolResult> {
    if (!this.client) throw new Error("Groww MCP not connected. Call startAuth() first.");
    logger.debug({ tool: name, args }, "Groww MCP: calling tool");
    const result = await this.client.callTool({ name, arguments: args });
    logger.debug({ tool: name, contentLength: (result.content as unknown[])?.length }, "Groww MCP: tool result received");
    return result as McpToolResult;
  }

  async getHoldings(): Promise<unknown> {
    const result = await this.callTool("get_equity_portfolio_holdings");
    return parseJsonContent(result) ?? extractTextContent(result);
  }

  async getPositions(): Promise<unknown[]> {
    const result = await this.callTool("get_my_trading_positions_today");
    return parseJsonContent<unknown[]>(result) ?? [];
  }

  async getLtp(symbols: string[]): Promise<Record<string, number>> {
    const result = await this.callTool("get_ltp", {
      symbols: symbols.join(","),
    });
    return parseJsonContent<Record<string, number>>(result) ?? {};
  }

  async getQuotes(symbols: string[]): Promise<unknown> {
    const result = await this.callTool("get_quotes_and_depth", {
      symbols: symbols.join(","),
    });
    return parseJsonContent(result) ?? extractTextContent(result);
  }

  async getMargins(): Promise<unknown> {
    const result = await this.callTool("get_available_margin_details");
    return parseJsonContent(result) ?? extractTextContent(result);
  }

  async getOrders(): Promise<unknown[]> {
    const result = await this.callTool("get_order_history_today");
    return parseJsonContent<unknown[]>(result) ?? [];
  }

  async getHistoricalData(symbol: string, interval?: string): Promise<unknown> {
    const result = await this.callTool("fetch_historical_candle_data", {
      symbol,
      ...(interval ? { interval } : {}),
    });
    return parseJsonContent(result) ?? extractTextContent(result);
  }
}

// Singleton instance
export const growwService = new GrowwMcpService();
