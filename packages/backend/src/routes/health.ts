import { Hono } from "hono";
import { checkDatabaseConnection } from "../config/database.js";
import { successResponse, errorResponse } from "@aimoney/shared";

export const healthRoutes = new Hono();

healthRoutes.get("/", async (c) => {
  const dbConnected = await checkDatabaseConnection();

  const status = {
    status: dbConnected ? "healthy" : "degraded",
    services: {
      database: dbConnected ? "connected" : "disconnected",
      zerodha_mcp: "not_configured",
      groww_mcp: "not_configured",
    },
    uptime: process.uptime(),
    timestamp: new Date().toISOString(),
  };

  if (!dbConnected) {
    return c.json(errorResponse("DB_DISCONNECTED", "Database is not reachable"), 503);
  }

  return c.json(successResponse(status));
});
