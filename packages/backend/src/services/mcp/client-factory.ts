import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { SSEClientTransport } from "@modelcontextprotocol/sdk/client/sse.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { logger } from "../../middleware/logger.js";

export interface McpClientConfig {
  name: string;
  serverUrl: string;
  version?: string;
  /** Optional headers to pass to the transport (e.g. Authorization) */
  headers?: Record<string, string>;
}

export async function createMcpClient(config: McpClientConfig): Promise<Client> {
  const client = new Client({
    name: config.name,
    version: config.version ?? "1.0.0",
  });

  const url = new URL(config.serverUrl);
  const requestInit: RequestInit | undefined = config.headers
    ? { headers: config.headers }
    : undefined;

  // Try StreamableHTTP first, fall back to SSE
  try {
    const transport = new StreamableHTTPClientTransport(url, { requestInit });
    await client.connect(transport);
    logger.info(`MCP client '${config.name}' connected via StreamableHTTP to ${config.serverUrl}`);
    return client;
  } catch (err) {
    logger.debug(`StreamableHTTP failed for '${config.name}', falling back to SSE`);
  }

  try {
    // For SSE: requestInit covers POST requests; eventSourceInit.fetch injects headers into the SSE GET stream
    const customHeaders = config.headers;
    const eventSourceInit = customHeaders
      ? {
          fetch: ((input: string | URL | globalThis.Request, init?: RequestInit) =>
            globalThis.fetch(input, {
              ...init,
              headers: { ...Object.fromEntries(new Headers(init?.headers).entries()), ...customHeaders },
            })) as typeof globalThis.fetch,
        }
      : undefined;

    const transport = new SSEClientTransport(url, { requestInit, eventSourceInit });
    await client.connect(transport);
    logger.info(`MCP client '${config.name}' connected via SSE to ${config.serverUrl}`);
    return client;
  } catch (err) {
    logger.error(`Failed to connect MCP client '${config.name}' to ${config.serverUrl}`);
    throw new Error(`MCP connection failed for ${config.name}: ${err}`);
  }
}
