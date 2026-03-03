import type {
  OAuthClientProvider,
  OAuthDiscoveryState,
} from "@modelcontextprotocol/sdk/client/auth.js";
import type {
  OAuthClientMetadata,
  OAuthClientInformationMixed,
  OAuthTokens,
} from "@modelcontextprotocol/sdk/shared/auth.js";
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { logger } from "../../middleware/logger.js";

/**
 * Persist Groww OAuth tokens to disk so they survive dev server restarts.
 * Stored at .groww-oauth-cache.json in the backend package root.
 */
const CACHE_FILE = path.join(process.cwd(), ".groww-oauth-cache.json");

interface OAuthCache {
  tokens?: OAuthTokens;
  clientInfo?: OAuthClientInformationMixed;
  discoveryState?: OAuthDiscoveryState;
}

function loadCache(): OAuthCache {
  try {
    if (fs.existsSync(CACHE_FILE)) {
      return JSON.parse(fs.readFileSync(CACHE_FILE, "utf-8"));
    }
  } catch {
    /* ignore corrupt cache */
  }
  return {};
}

function saveCache(cache: OAuthCache): void {
  try {
    fs.writeFileSync(CACHE_FILE, JSON.stringify(cache, null, 2));
  } catch (err) {
    logger.warn({ err }, "Failed to save Groww OAuth cache");
  }
}

function clearCacheFile(): void {
  try {
    if (fs.existsSync(CACHE_FILE)) fs.unlinkSync(CACHE_FILE);
  } catch { /* ignore */ }
}

/**
 * Groww's OAuth server uses a shared client with fixed redirect URIs.
 * The only localhost option is: http://localhost:52155/oauth/callback
 */
const GROWW_CALLBACK_PORT = 52155;
const REDIRECT_URL = `http://localhost:${GROWW_CALLBACK_PORT}/oauth/callback`;

/**
 * OAuth client provider for Groww MCP.
 *
 * Implements the MCP SDK's OAuthClientProvider interface to handle
 * the full OAuth 2.0 authorization code + PKCE flow.
 *
 * Uses Groww's fixed redirect URI on port 52155. A temporary HTTP server
 * is started on that port to catch the OAuth callback.
 */
export class GrowwOAuthProvider implements OAuthClientProvider {
  private _tokens: OAuthTokens | undefined;
  private _clientInfo: OAuthClientInformationMixed | undefined;
  private _codeVerifier = "";
  private _discoveryState: OAuthDiscoveryState | undefined;

  private _authResolve: ((authUrl: URL) => void) | null = null;
  private _authorizationUrl: URL | null = null;

  /** Resolves with the authorization code from the callback */
  private _codeResolve: ((code: string) => void) | null = null;
  private _callbackServer: http.Server | null = null;

  constructor() {
    // Load persisted tokens from disk
    const cache = loadCache();
    if (cache.tokens) {
      this._tokens = cache.tokens;
      logger.info("Groww OAuth: loaded cached tokens from disk");
    }
    if (cache.clientInfo) this._clientInfo = cache.clientInfo;
    if (cache.discoveryState) this._discoveryState = cache.discoveryState;
  }

  get redirectUrl(): string | URL {
    return REDIRECT_URL;
  }

  get clientMetadata(): OAuthClientMetadata {
    return {
      client_name: "AIMoney Portfolio Manager",
      redirect_uris: [REDIRECT_URL],
      grant_types: ["authorization_code"],
      response_types: ["code"],
      token_endpoint_auth_method: "client_secret_basic",
    };
  }

  async clientInformation(): Promise<OAuthClientInformationMixed | undefined> {
    return this._clientInfo;
  }

  async saveClientInformation(info: OAuthClientInformationMixed): Promise<void> {
    this._clientInfo = info;
    saveCache({ tokens: this._tokens, clientInfo: this._clientInfo, discoveryState: this._discoveryState });
    logger.debug("Groww OAuth: client info saved");
  }

  async tokens(): Promise<OAuthTokens | undefined> {
    return this._tokens;
  }

  async saveTokens(tokens: OAuthTokens): Promise<void> {
    this._tokens = tokens;
    saveCache({ tokens: this._tokens, clientInfo: this._clientInfo, discoveryState: this._discoveryState });
    logger.info("Groww OAuth: tokens saved (persisted to disk)");
  }

  async redirectToAuthorization(authorizationUrl: URL): Promise<void> {
    this._authorizationUrl = authorizationUrl;
    logger.info({ url: authorizationUrl.toString() }, "Groww OAuth: authorization URL generated");
    if (this._authResolve) {
      this._authResolve(authorizationUrl);
      this._authResolve = null;
    }
  }

  async saveCodeVerifier(codeVerifier: string): Promise<void> {
    this._codeVerifier = codeVerifier;
  }

  async codeVerifier(): Promise<string> {
    return this._codeVerifier;
  }

  async saveDiscoveryState(state: OAuthDiscoveryState): Promise<void> {
    this._discoveryState = state;
    saveCache({ tokens: this._tokens, clientInfo: this._clientInfo, discoveryState: this._discoveryState });
  }

  async discoveryState(): Promise<OAuthDiscoveryState | undefined> {
    return this._discoveryState;
  }

  // ─── Helpers ──────────────────────────────────────────────────────

  waitForAuthUrl(): Promise<URL> {
    if (this._authorizationUrl) {
      const url = this._authorizationUrl;
      this._authorizationUrl = null;
      return Promise.resolve(url);
    }
    return new Promise((resolve) => {
      this._authResolve = resolve;
    });
  }

  /**
   * Start a temporary HTTP server on port 52155 to catch the OAuth callback.
   * Returns a promise that resolves with the authorization code.
   */
  startCallbackServer(): Promise<string> {
    return new Promise((resolve, reject) => {
      if (this._callbackServer) {
        // Already running — just wait for the code
        this._codeResolve = resolve;
        return;
      }

      this._codeResolve = resolve;

      this._callbackServer = http.createServer((req, res) => {
        const url = new URL(req.url ?? "/", `http://localhost:${GROWW_CALLBACK_PORT}`);

        if (url.pathname === "/oauth/callback") {
          const code = url.searchParams.get("code");
          const error = url.searchParams.get("error");

          if (error) {
            const desc = url.searchParams.get("error_description") ?? error;
            res.writeHead(200, { "Content-Type": "text/html" });
            res.end(`
              <html><body style="font-family: system-ui; padding: 40px; text-align: center;">
                <h2 style="color: #cf1322;">Groww Authorization Failed</h2>
                <p>${desc}</p>
                <p>You can close this tab and try again from AIMoney.</p>
              </body></html>
            `);
            this.stopCallbackServer();
            reject(new Error(`Groww OAuth error: ${desc}`));
            return;
          }

          if (code) {
            res.writeHead(200, { "Content-Type": "text/html" });
            res.end(`
              <html><body style="font-family: system-ui; padding: 40px; text-align: center;">
                <h2 style="color: #3f8600;">Groww Connected!</h2>
                <p>Your Groww account is now linked to AIMoney.</p>
                <p>You can close this tab and return to the AIMoney dashboard.</p>
                <script>setTimeout(() => window.close(), 2000);</script>
              </body></html>
            `);
            logger.info("Groww OAuth: authorization code received via callback");
            if (this._codeResolve) {
              this._codeResolve(code);
              this._codeResolve = null;
            }
            // Stop the server after a short delay to let the response finish
            setTimeout(() => this.stopCallbackServer(), 1000);
            return;
          }

          res.writeHead(400, { "Content-Type": "text/plain" });
          res.end("Missing authorization code");
          return;
        }

        res.writeHead(404, { "Content-Type": "text/plain" });
        res.end("Not found");
      });

      this._callbackServer.listen(GROWW_CALLBACK_PORT, () => {
        logger.info({ port: GROWW_CALLBACK_PORT }, "Groww OAuth callback server started");
      });

      this._callbackServer.on("error", (err: NodeJS.ErrnoException) => {
        if (err.code === "EADDRINUSE") {
          logger.warn({ port: GROWW_CALLBACK_PORT }, "Callback port already in use — another callback server may be running");
          // Try to resolve with the existing server
          this._callbackServer = null;
        } else {
          reject(err);
        }
      });

      // Timeout after 10 minutes
      setTimeout(() => {
        if (this._codeResolve) {
          this._codeResolve = null;
          this.stopCallbackServer();
          reject(new Error("Groww OAuth callback timed out (10 minutes)"));
        }
      }, 600_000);
    });
  }

  stopCallbackServer(): void {
    if (this._callbackServer) {
      this._callbackServer.close();
      this._callbackServer = null;
      logger.debug("Groww OAuth callback server stopped");
    }
  }

  clear(): void {
    this._tokens = undefined;
    this._clientInfo = undefined;
    this._codeVerifier = "";
    this._discoveryState = undefined;
    this._authorizationUrl = null;
    this._authResolve = null;
    this._codeResolve = null;
    this.stopCallbackServer();
    clearCacheFile();
  }

  hasTokens(): boolean {
    return this._tokens !== undefined;
  }
}
