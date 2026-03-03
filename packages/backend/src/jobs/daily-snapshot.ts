import cron from "node-cron";
import { db } from "../config/database.js";
import { investors } from "../db/schema/index.js";
import { fetchUnifiedHoldings } from "../services/portfolio/aggregator.js";
import { createSnapshot } from "../services/portfolio/snapshot.js";
import { logger } from "../middleware/logger.js";

// Daily portfolio snapshot — runs at 6:30 PM IST (1:00 PM UTC) on weekdays
// After Indian market close (3:30 PM IST) with buffer for settlement
const DAILY_SNAPSHOT_CRON = "0 13 * * 1-5";

export function scheduleDailySnapshot(): void {
  cron.schedule(DAILY_SNAPSHOT_CRON, async () => {
    logger.info("Starting daily portfolio snapshot job");

    try {
      const allInvestors = await db.select().from(investors);

      for (const investor of allInvestors) {
        try {
          const holdings = await fetchUnifiedHoldings();
          if (holdings.length > 0) {
            const snapshot = await createSnapshot(investor.id, holdings);
            logger.info(
              { investorId: investor.id, snapshotId: snapshot.id },
              "Daily snapshot created",
            );
          } else {
            logger.warn({ investorId: investor.id }, "No holdings found, skipping snapshot");
          }
        } catch (err) {
          logger.error({ err, investorId: investor.id }, "Failed to create daily snapshot");
        }
      }

      logger.info("Daily snapshot job complete");
    } catch (err) {
      logger.error({ err }, "Daily snapshot job failed");
    }
  });

  logger.info(`Daily snapshot job scheduled: ${DAILY_SNAPSHOT_CRON}`);
}
