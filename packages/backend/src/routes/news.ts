import { Hono } from "hono";
import { desc, eq, sql } from "drizzle-orm";
import { db } from "../config/database.js";
import { newsEvents } from "../db/schema/index.js";
import { successResponse, errorResponse } from "@aimoney/shared";
import { fetchNewsFromAllSources } from "../services/news/fetcher.js";
import { analyzeAndStoreNews, startReanalysis, getAnalysisStatus } from "../services/news/analyzer.js";
import { getLatestInsights, startInsightsGeneration } from "../services/news/insights.js";
import { logger } from "../middleware/logger.js";

export const newsRoutes = new Hono();

// Get recent news with decision factors
newsRoutes.get("/", async (c) => {
  const limit = Number(c.req.query("limit") ?? "20");
  const impactLevel = c.req.query("impact");

  let query = db
    .select()
    .from(newsEvents)
    .orderBy(desc(newsEvents.publishedAt))
    .limit(limit);

  if (impactLevel) {
    query = query.where(eq(newsEvents.impactLevel, impactLevel)) as typeof query;
  }

  const articles = await query;

  return c.json(successResponse(articles));
});

// Trigger news analysis
newsRoutes.post("/analyze", async (c) => {
  try {
    logger.info("Starting news fetch + analysis");

    const articles = await fetchNewsFromAllSources();

    if (articles.length === 0) {
      return c.json(
        successResponse({
          message: "No new articles found from news sources.",
          fetched: 0,
          analyzed: 0,
        }),
      );
    }

    const storedCount = await analyzeAndStoreNews(articles);

    return c.json(
      successResponse({
        fetched: articles.length,
        analyzed: storedCount,
        message: `Fetched ${articles.length} articles, analyzed and stored ${storedCount}.`,
      }),
    );
  } catch (err) {
    logger.error({ err }, "News analysis failed");
    return c.json(
      errorResponse("ANALYSIS_FAILED", "News fetch/analysis failed."),
      500,
    );
  }
});

// Re-analyze existing articles (runs in background, returns immediately)
newsRoutes.post("/reanalyze", (c) => {
  const result = startReanalysis();
  if (!result.started) {
    return c.json(
      successResponse({
        message: "Analysis already in progress.",
        ...getAnalysisStatus(),
      }),
    );
  }
  return c.json(
    successResponse({
      message: "Re-analysis started in background. Check /news/analysis-status for progress.",
      ...getAnalysisStatus(),
    }),
  );
});

// Check analysis progress
newsRoutes.get("/analysis-status", (c) => {
  return c.json(successResponse(getAnalysisStatus()));
});

// Get latest personalized insights for an investor
newsRoutes.get("/insights/:investorId", async (c) => {
  const investorId = c.req.param("investorId");
  const result = await getLatestInsights(investorId);
  return c.json(successResponse(result));
});

// Trigger async personalized insights generation (returns immediately)
newsRoutes.post("/insights/:investorId", async (c) => {
  const investorId = c.req.param("investorId");

  try {
    const result = await startInsightsGeneration(investorId);
    return c.json(successResponse({
      message: result.status === "generating"
        ? "Insights generation started. Poll GET /news/insights/:investorId for results."
        : "Already generating. Please wait.",
      ...result,
    }));
  } catch (err) {
    logger.error({ err, investorId }, "Failed to start insights generation");
    return c.json(
      errorResponse("INSIGHTS_FAILED", "Failed to start insights generation."),
      500,
    );
  }
});

// Get news events affecting a specific asset
newsRoutes.get("/impact/:asset", async (c) => {
  const asset = c.req.param("asset");

  const articles = await db
    .select()
    .from(newsEvents)
    .where(sql`${newsEvents.affectedAssets}::jsonb @> ${JSON.stringify([asset])}::jsonb`)
    .orderBy(desc(newsEvents.publishedAt))
    .limit(20);

  return c.json(successResponse(articles));
});
