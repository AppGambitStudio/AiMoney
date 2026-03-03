import { Hono } from "hono";
import { successResponse, errorResponse } from "@aimoney/shared";
import { zerodhaService } from "../services/mcp/zerodha.js";
import { growwService } from "../services/mcp/groww.js";
import { logger } from "../middleware/logger.js";

export const brokerAuthRoutes = new Hono();

// ─── Status ─────────────────────────────────────────────────────────
// GET /api/v1/brokers/status
brokerAuthRoutes.get("/status", (c) => {
  return c.json(
    successResponse({
      zerodha: {
        connected: zerodhaService.isConnected(),
        authenticated: zerodhaService.isAuthenticated(),
      },
      groww: {
        connected: growwService.isConnected(),
        authenticated: growwService.isAuthenticated(),
      },
    }),
  );
});

// ─── Zerodha ────────────────────────────────────────────────────────

// Step 1: GET /brokers/zerodha/auth-url
// Connect MCP transport → call `login` tool → return auth URL
brokerAuthRoutes.get("/zerodha/auth-url", async (c) => {
  try {
    // Connect transport if not already connected
    if (!zerodhaService.isConnected()) {
      await zerodhaService.connect();
    }

    // Call the `login` MCP tool to get the auth URL
    const { url, warning } = await zerodhaService.getLoginUrl();

    if (!url) {
      return c.json(
        errorResponse("NO_AUTH_URL", "Zerodha MCP did not return a login URL. The session may already be authenticated."),
        400,
      );
    }

    return c.json(
      successResponse({
        authUrl: url,
        warning,
        message: "Open this URL in your browser to authenticate with Zerodha. After logging in, come back and click 'Verify Connection'.",
      }),
    );
  } catch (err) {
    logger.error({ err }, "Failed to get Zerodha auth URL");
    return c.json(
      errorResponse("MCP_AUTH_FAILED", `Could not get Zerodha login URL: ${err}`),
      500,
    );
  }
});

// Step 2: POST /brokers/zerodha/verify
// Verify the MCP session is authenticated after user logs in
brokerAuthRoutes.post("/zerodha/verify", async (c) => {
  try {
    if (!zerodhaService.isConnected()) {
      return c.json(
        errorResponse("NOT_CONNECTED", "Zerodha MCP transport not connected. Start the auth flow first."),
        400,
      );
    }

    const isAuth = await zerodhaService.verifyAuth();

    if (isAuth) {
      return c.json(
        successResponse({
          authenticated: true,
          message: "Zerodha session verified. Your portfolio data is now accessible.",
        }),
      );
    }

    return c.json(
      successResponse({
        authenticated: false,
        message: "Not authenticated yet. Complete the login in your browser, then try again.",
      }),
    );
  } catch (err) {
    logger.error({ err }, "Zerodha verify failed");
    return c.json(errorResponse("VERIFY_FAILED", `Zerodha verification failed: ${err}`), 500);
  }
});

// POST /brokers/zerodha/disconnect
brokerAuthRoutes.post("/zerodha/disconnect", async (c) => {
  await zerodhaService.disconnect();
  return c.json(successResponse({ message: "Zerodha MCP disconnected." }));
});

// ─── Groww (OAuth 2.0 + PKCE) ──────────────────────────────────────

// Step 1: GET /brokers/groww/auth-url
// Starts the OAuth flow — the SDK discovers Groww's OAuth endpoints,
// registers a dynamic client, and returns the authorization URL.
brokerAuthRoutes.get("/groww/auth-url", async (c) => {
  try {
    const authUrl = await growwService.startAuth();

    if (!authUrl) {
      // Already authenticated (tokens were still valid)
      return c.json(
        successResponse({
          authUrl: "",
          message: "Groww is already authenticated. No login needed.",
        }),
      );
    }

    return c.json(
      successResponse({
        authUrl,
        message: "Open this URL in your browser to authorize AIMoney with your Groww account. After authorizing, you'll be redirected back automatically.",
      }),
    );
  } catch (err) {
    logger.error({ err }, "Failed to start Groww OAuth flow");
    return c.json(
      errorResponse("MCP_AUTH_FAILED", `Could not start Groww authentication: ${err}`),
      500,
    );
  }
});

// Step 2: POST /brokers/groww/verify
// Check if the OAuth flow completed and the connection is authenticated.
brokerAuthRoutes.post("/groww/verify", async (c) => {
  try {
    if (growwService.isAuthenticated()) {
      return c.json(
        successResponse({
          authenticated: true,
          message: "Groww session verified. Your portfolio data is now accessible.",
        }),
      );
    }

    return c.json(
      successResponse({
        authenticated: false,
        message: "Not authenticated yet. Complete the Groww authorization in your browser, then try again.",
      }),
    );
  } catch (err) {
    logger.error({ err }, "Groww verify failed");
    return c.json(errorResponse("VERIFY_FAILED", `Groww verification failed: ${err}`), 500);
  }
});

// POST /brokers/groww/callback — manual code exchange (fallback if callback server missed it)
brokerAuthRoutes.post("/groww/callback", async (c) => {
  try {
    const body = await c.req.json().catch(() => ({}));
    const code = body.code as string | undefined;

    if (!code) {
      return c.json(errorResponse("MISSING_CODE", "Provide { code: '...' } from the OAuth redirect URL"), 400);
    }

    logger.info("Groww OAuth: manual code exchange via /groww/callback");

    // If not already in auth flow, start a fresh connection with cached client info
    if (!growwService.isConnected()) {
      // Need to start auth first to set up transport, then finish with the code
      const authUrl = await growwService.startAuth();
      if (!authUrl) {
        // Already authenticated
        return c.json(successResponse({ authenticated: true, message: "Already authenticated" }));
      }
    }

    const success = await growwService.finishAuth(code);

    if (success) {
      return c.json(successResponse({
        authenticated: true,
        message: "Groww authenticated successfully via manual code exchange.",
        tools: growwService.getAvailableTools(),
      }));
    }

    return c.json(errorResponse("AUTH_FAILED", "Token exchange failed. The code may be expired — try getting a new auth URL."), 400);
  } catch (err) {
    logger.error({ err }, "Groww manual callback failed");
    return c.json(errorResponse("CALLBACK_FAILED", `Groww manual callback failed: ${err}`), 500);
  }
});

// GET /brokers/groww/debug — test Groww MCP connection and list tools
brokerAuthRoutes.get("/groww/debug", async (c) => {
  try {
    const status = {
      connected: growwService.isConnected(),
      authenticated: growwService.isAuthenticated(),
      availableTools: growwService.getAvailableTools(),
      hasTokens: growwService.oauthProvider.hasTokens(),
    };

    if (!status.authenticated) {
      return c.json(successResponse({ ...status, message: "Groww not authenticated" }));
    }

    // Try to discover tools
    const tools = await growwService.discoverTools();

    // Try calling getPortfolio
    let holdingsResult: unknown = null;
    let holdingsError: string | null = null;
    try {
      holdingsResult = await growwService.getHoldings();
    } catch (err) {
      holdingsError = String(err);
    }

    return c.json(
      successResponse({
        ...status,
        availableTools: tools,
        holdingsResult,
        holdingsError,
      }),
    );
  } catch (err) {
    logger.error({ err }, "Groww debug endpoint failed");
    return c.json(errorResponse("DEBUG_FAILED", `Groww debug failed: ${err}`), 500);
  }
});

// POST /brokers/groww/disconnect
brokerAuthRoutes.post("/groww/disconnect", async (c) => {
  await growwService.disconnect();
  return c.json(successResponse({ message: "Groww MCP disconnected." }));
});
