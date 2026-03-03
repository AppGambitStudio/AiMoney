import { eq } from "drizzle-orm";
import { db } from "../../config/database.js";
import { holdings, portfolioSnapshots } from "../../db/schema/index.js";
import { zerodhaService } from "../mcp/zerodha.js";
import { growwService } from "../mcp/groww.js";
import { logger } from "../../middleware/logger.js";

/** Extract a numeric price from various LTP response formats */
function extractPrice(raw: unknown): number | null {
  if (typeof raw === "number") return raw;
  if (typeof raw === "object" && raw != null) {
    const obj = raw as Record<string, unknown>;
    if (typeof obj.last_price === "number") return obj.last_price;
    if (typeof obj.ltp === "number") return obj.ltp;
  }
  return null;
}

/**
 * Refresh LTP prices for all holdings in the latest snapshot.
 * This is a lightweight alternative to full portfolio sync —
 * it only updates prices, not positions/quantities.
 *
 * Fetches prices from both Zerodha and Groww (when authenticated)
 * and merges results into a unified price map keyed by holding ID.
 */
export async function refreshLtpPrices(investorId: string, snapshotId: string) {
  // 1. Fetch holdings for this snapshot
  const snapshotHoldings = await db.query.holdings.findMany({
    where: eq(holdings.snapshotId, snapshotId),
  });

  if (snapshotHoldings.length === 0) {
    return { updated: 0, message: "No holdings to refresh" };
  }

  // 2. Separate holdings into Zerodha and Groww groups
  const zerodhaKeys: string[] = [];
  const zerodhaKeyToId = new Map<string, string>();

  const growwSymbols: string[] = [];
  const growwSymbolToId = new Map<string, string>();

  for (const h of snapshotHoldings) {
    const broker = h.broker ?? "";

    if (broker.includes("groww") && h.tradingSymbol) {
      // Groww holdings — use plain tradingSymbol
      growwSymbols.push(h.tradingSymbol);
      growwSymbolToId.set(h.tradingSymbol, h.id);
    } else if (h.exchange && h.tradingSymbol) {
      // Zerodha stocks — use EXCHANGE:SYMBOL format
      const key = `${h.exchange}:${h.tradingSymbol}`;
      zerodhaKeys.push(key);
      zerodhaKeyToId.set(key, h.id);
    }
  }

  if (zerodhaKeys.length === 0 && growwSymbols.length === 0) {
    return { updated: 0, message: "No instruments with exchange data for LTP refresh" };
  }

  // 3. Fetch LTP from both brokers in parallel
  const ltpFetches: Promise<void>[] = [];

  // Unified price map: holdingId -> price
  const priceMap = new Map<string, number>();

  if (zerodhaKeys.length > 0) {
    ltpFetches.push(
      (async () => {
        logger.info({ investorId, count: zerodhaKeys.length }, "Fetching LTP from Zerodha");
        try {
          const data = await zerodhaService.getLtp(zerodhaKeys);
          if (data) {
            for (const [key, raw] of Object.entries(data)) {
              const price = extractPrice(raw);
              const holdingId = zerodhaKeyToId.get(key);
              if (price != null && price > 0 && holdingId) {
                priceMap.set(holdingId, price);
              }
            }
          }
        } catch (err) {
          logger.warn({ err }, "Zerodha LTP fetch failed — skipping Zerodha prices");
        }
      })(),
    );
  }

  if (growwSymbols.length > 0 && growwService.isAuthenticated()) {
    ltpFetches.push(
      (async () => {
        logger.info({ investorId, count: growwSymbols.length }, "Fetching LTP from Groww");
        try {
          const data = await growwService.getLtp(growwSymbols);
          if (data) {
            for (const [symbol, raw] of Object.entries(data)) {
              const price = extractPrice(raw);
              const holdingId = growwSymbolToId.get(symbol);
              if (price != null && price > 0 && holdingId) {
                priceMap.set(holdingId, price);
              }
            }
          }
        } catch (err) {
          logger.warn({ err }, "Groww LTP fetch failed — skipping Groww prices");
        }
      })(),
    );
  } else if (growwSymbols.length > 0) {
    logger.info({ count: growwSymbols.length }, "Skipping Groww LTP — not authenticated");
  }

  await Promise.all(ltpFetches);

  if (priceMap.size === 0) {
    return { updated: 0, message: "No LTP data returned from any broker" };
  }

  // 4. Update each holding with fresh price
  let updatedCount = 0;
  let newTotalValue = 0;
  let newTotalPnl = 0;
  let totalInvested = 0;

  for (const h of snapshotHoldings) {
    const newPrice = priceMap.get(h.id) ?? null;

    if (newPrice != null && newPrice > 0) {
      const newCurrentValue = h.quantity * newPrice;
      const newPnl = newCurrentValue - h.investedValue;
      const newPnlPct = h.investedValue > 0 ? (newPnl / h.investedValue) * 100 : 0;

      await db
        .update(holdings)
        .set({
          currentPrice: newPrice,
          currentValue: newCurrentValue,
          pnl: newPnl,
          pnlPct: Math.round(newPnlPct * 100) / 100,
        })
        .where(eq(holdings.id, h.id));

      newTotalValue += newCurrentValue;
      newTotalPnl += newPnl;
      totalInvested += h.investedValue;
      updatedCount++;
    } else {
      // Keep existing values for non-updated holdings
      newTotalValue += h.currentValue ?? h.investedValue;
      newTotalPnl += h.pnl ?? 0;
      totalInvested += h.investedValue;
    }
  }

  // 5. Update snapshot totals
  const newTotalPnlPct = totalInvested > 0 ? (newTotalPnl / totalInvested) * 100 : 0;

  await db
    .update(portfolioSnapshots)
    .set({
      totalValue: newTotalValue,
      totalPnl: newTotalPnl,
      totalPnlPct: Math.round(newTotalPnlPct * 100) / 100,
    })
    .where(eq(portfolioSnapshots.id, snapshotId));

  logger.info(
    { investorId, updatedCount, newTotalValue },
    "LTP refresh completed",
  );

  return {
    updated: updatedCount,
    totalValue: newTotalValue,
    totalPnl: newTotalPnl,
    totalPnlPct: Math.round(newTotalPnlPct * 100) / 100,
  };
}
