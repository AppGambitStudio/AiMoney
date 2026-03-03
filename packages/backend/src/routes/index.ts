import { Hono } from "hono";
import { healthRoutes } from "./health.js";
import { investorRoutes } from "./investor.js";
import { portfolioRoutes } from "./portfolio.js";
import { snapshotRoutes } from "./snapshot.js";
import { newsRoutes } from "./news.js";
import { brokerAuthRoutes } from "./broker-auth.js";
import { systemRoutes } from "./system.js";

export function registerRoutes(app: Hono) {
  app.route("/health", healthRoutes);
  app.route("/api/v1/system", systemRoutes);
  app.route("/api/v1/investors", investorRoutes);
  app.route("/api/v1/portfolio", portfolioRoutes);
  app.route("/api/v1/snapshots", snapshotRoutes);
  app.route("/api/v1/news", newsRoutes);
  app.route("/api/v1/brokers", brokerAuthRoutes);
}
