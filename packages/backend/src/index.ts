import { serve } from "@hono/node-server";
import { Hono } from "hono";
import { cors } from "hono/cors";
import { env } from "./config/env.js";
import { requestLogger, logger } from "./middleware/logger.js";
import { globalErrorHandler } from "./middleware/error-handler.js";
import { registerRoutes } from "./routes/index.js";
import { scheduleDailySnapshot } from "./jobs/daily-snapshot.js";
import { scheduleNewsDigest } from "./jobs/news-digest.js";

const app = new Hono();

// Middleware
app.use("*", cors({ origin: ["http://localhost:5173", "http://localhost:3000"] }));
app.use("*", requestLogger);
app.onError(globalErrorHandler);

// Routes
registerRoutes(app);

// Start server
serve({ fetch: app.fetch, port: env.PORT }, (info) => {
  logger.info(`AIMoney backend running on http://localhost:${info.port}`);
  logger.info(`Environment: ${env.NODE_ENV}`);

  // Schedule cron jobs
  scheduleDailySnapshot();
  scheduleNewsDigest();
});
