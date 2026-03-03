import { eq, isNull, desc } from "drizzle-orm";
import { callLlm } from "../llm/router.js";
import { NEWS_ANALYSIS_SYSTEM } from "../llm/prompts.js";
import { db } from "../../config/database.js";
import { newsEvents } from "../../db/schema/index.js";
import { logger } from "../../middleware/logger.js";

/** Strip markdown code fences (```json ... ```) from LLM output */
function stripCodeFences(text: string): string {
  return text.replace(/^```(?:json)?\s*\n?/i, "").replace(/\n?```\s*$/i, "").trim();
}

function parseLlmJson(content: string): any[] | null {
  // Try direct parse first
  let text = content.trim();

  // Strip markdown code fences if present
  text = stripCodeFences(text);

  // Try to find JSON array in the text
  const arrayStart = text.indexOf("[");
  const arrayEnd = text.lastIndexOf("]");
  if (arrayStart !== -1 && arrayEnd > arrayStart) {
    text = text.slice(arrayStart, arrayEnd + 1);
  }

  try {
    const parsed = JSON.parse(text);
    return Array.isArray(parsed) ? parsed : [parsed];
  } catch {
    logger.warn({ raw: text.slice(0, 300) }, "Failed to parse LLM response as JSON");
    return null;
  }
}

interface RawArticle {
  title: string;
  source: string;
  url?: string;
  publishedAt: Date;
  content?: string;
}

// Track background analysis progress
let analysisInProgress = false;
let analysisProgress = { total: 0, processed: 0, errors: 0 };

export function getAnalysisStatus() {
  return { inProgress: analysisInProgress, ...analysisProgress };
}

/** Fetch new articles and analyze them, skipping duplicates */
export async function analyzeAndStoreNews(articles: RawArticle[]): Promise<number> {
  // Get existing URLs to skip duplicates
  const existingRows = await db
    .select({ url: newsEvents.url })
    .from(newsEvents)
    .limit(500);
  const existingUrls = new Set(existingRows.map((r) => r.url).filter(Boolean));

  const newArticles = articles.filter((a) => !a.url || !existingUrls.has(a.url));
  logger.info({ total: articles.length, new: newArticles.length, skipped: articles.length - newArticles.length }, "Dedup check");

  if (newArticles.length === 0) {
    logger.info("No new articles to process");
    return 0;
  }

  let count = 0;
  const batchSize = 5;

  for (let i = 0; i < newArticles.length; i += batchSize) {
    const batch = newArticles.slice(i, i + batchSize);
    const analyses = await analyzeBatchLlm(batch);

    for (let j = 0; j < batch.length; j++) {
      const article = batch[j];
      const analysis = analyses?.[j];
      try {
        await db.insert(newsEvents).values({
          title: article.title,
          source: article.source,
          url: article.url,
          publishedAt: article.publishedAt,
          category: analysis?.category,
          summary: analysis?.summary ?? article.content?.slice(0, 300),
          sentiment: analysis?.sentiment,
          impactLevel: analysis?.impactLevel ?? analysis?.impact_level,
          affectedAssets: analysis?.affectedAssets ?? [],
          decisionFactors: analysis?.decisionFactors ?? [],
          rawContent: article.content,
          analyzedAt: analysis ? new Date() : null,
        }).onConflictDoNothing({ target: newsEvents.url });
        count++;
      } catch (err) {
        logger.error({ err, title: article.title }, "Failed to store article");
      }
    }
  }

  return count;
}

/** Re-analyze existing unprocessed articles — runs in background */
export function startReanalysis(): { started: boolean; pending: number } {
  if (analysisInProgress) {
    return { started: false, pending: analysisProgress.total - analysisProgress.processed };
  }

  // Fire and forget
  runReanalysis().catch((err) => {
    logger.error({ err }, "Background reanalysis failed");
    analysisInProgress = false;
  });

  return { started: true, pending: 0 };
}

async function runReanalysis() {
  const unanalyzed = await db
    .select()
    .from(newsEvents)
    .where(isNull(newsEvents.analyzedAt))
    .orderBy(desc(newsEvents.publishedAt))
    .limit(50);

  if (unanalyzed.length === 0) {
    logger.info("No unanalyzed articles found");
    return;
  }

  analysisInProgress = true;
  analysisProgress = { total: unanalyzed.length, processed: 0, errors: 0 };
  logger.info({ count: unanalyzed.length }, "Starting background re-analysis");

  const batchSize = 5;

  for (let i = 0; i < unanalyzed.length; i += batchSize) {
    const batch = unanalyzed.slice(i, i + batchSize);
    const analyses = await analyzeBatchLlm(batch.map((a) => ({
      title: a.title,
      source: a.source,
      url: a.url ?? undefined,
      publishedAt: a.publishedAt,
      content: a.rawContent ?? a.summary ?? undefined,
    })));

    for (let j = 0; j < batch.length; j++) {
      const article = batch[j];
      const analysis = analyses?.[j];

      if (analysis) {
        try {
          await db
            .update(newsEvents)
            .set({
              category: analysis.category ?? null,
              summary: analysis.summary ?? article.rawContent?.slice(0, 300),
              sentiment: analysis.sentiment ?? null,
              impactLevel: analysis.impactLevel ?? analysis.impact_level ?? null,
              affectedAssets: analysis.affectedAssets ?? [],
              decisionFactors: analysis.decisionFactors ?? [],
              analyzedAt: new Date(),
            })
            .where(eq(newsEvents.id, article.id));
          analysisProgress.processed++;
        } catch (err) {
          analysisProgress.errors++;
          logger.error({ err, id: article.id }, "Failed to update article");
        }
      } else {
        analysisProgress.processed++;
      }
    }

    logger.info({ processed: analysisProgress.processed, total: analysisProgress.total }, "Re-analysis progress");
  }

  analysisInProgress = false;
  logger.info(analysisProgress, "Re-analysis complete");
}

/** Send a batch of articles to LLM for analysis */
async function analyzeBatchLlm(articles: RawArticle[]): Promise<any[] | null> {
  const userMessage = JSON.stringify(
    articles.map((a) => ({
      title: a.title,
      content: (a.content ?? "").slice(0, 500),
      source: a.source,
      date: a.publishedAt instanceof Date ? a.publishedAt.toISOString() : a.publishedAt,
    })),
  );

  try {
    const response = await callLlm("news_analysis", NEWS_ANALYSIS_SYSTEM, userMessage);
    return parseLlmJson(response.content);
  } catch (err) {
    logger.warn({ err }, "LLM analysis failed for batch");
    return null;
  }
}
