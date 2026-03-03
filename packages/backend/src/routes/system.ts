import { Hono } from "hono";
import { successResponse } from "@aimoney/shared";
import { zerodhaService } from "../services/mcp/zerodha.js";
import { growwService } from "../services/mcp/groww.js";

export const systemRoutes = new Hono();

// GET /api/v1/system/mcp-status — Zerodha + Groww MCP connection status
systemRoutes.get("/mcp-status", (c) => {
  return c.json(
    successResponse({
      zerodha: {
        connected: zerodhaService.isConnected(),
        serverUrl: "https://mcp.kite.trade/mcp",
      },
      groww: {
        connected: growwService.isConnected(),
        serverUrl: "https://mcp.groww.in/mcp",
      },
    }),
  );
});
