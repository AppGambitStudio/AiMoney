import cron from "node-cron";
import { fetchNewsFromAllSources } from "../services/news/fetcher.js";
import { analyzeAndStoreNews } from "../services/news/analyzer.js";
import { logger } from "../middleware/logger.js";

// News digest — runs every 4 hours (matching Alpha Vantage free tier limits)
const NEWS_DIGEST_CRON = "0 */4 * * *";

export function scheduleNewsDigest(): void {
  cron.schedule(NEWS_DIGEST_CRON, async () => {
    logger.info("Starting news digest job");

    try {
      const articles = await fetchNewsFromAllSources();

      if (articles.length === 0) {
        logger.info("No new articles found");
        return;
      }

      const storedCount = await analyzeAndStoreNews(articles);
      logger.info(
        { fetched: articles.length, stored: storedCount },
        "News digest job complete",
      );
    } catch (err) {
      logger.error({ err }, "News digest job failed");
    }
  });

  logger.info(`News digest job scheduled: ${NEWS_DIGEST_CRON}`);
}
