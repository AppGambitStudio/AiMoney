import type { UnifiedHolding, AssetClass } from "@aimoney/shared";
import { GOLD_INSTRUMENTS, SILVER_INSTRUMENTS } from "@aimoney/shared";
import { zerodhaService } from "../mcp/zerodha.js";
import { growwService } from "../mcp/groww.js";
import { logger } from "../../middleware/logger.js";

export async function fetchUnifiedHoldings(): Promise<UnifiedHolding[]> {
  const holdings: UnifiedHolding[] = [];

  logger.info(
    { zerodhaAuth: zerodhaService.isAuthenticated(), growwAuth: growwService.isAuthenticated() },
    "Aggregator: broker auth status before fetching holdings",
  );

  // Fetch from Zerodha (stocks + MF)
  if (zerodhaService.isAuthenticated()) {
    try {
      const [stockHoldings, mfHoldings] = await Promise.all([
        zerodhaService.getHoldings(),
        zerodhaService.getMfHoldings(),
      ]);

      for (const h of stockHoldings as any[]) {
        holdings.push({
          broker: "zerodha",
          instrumentToken: String(h.instrument_token ?? ""),
          exchange: h.exchange ?? undefined,
          tradingSymbol: h.tradingsymbol ?? h.trading_symbol ?? "",
          instrumentName: h.tradingsymbol ?? h.trading_symbol ?? "",
          assetClass: classifyInstrument(h.tradingsymbol ?? h.trading_symbol ?? ""),
          quantity: h.quantity ?? 0,
          avgPrice: h.average_price ?? 0,
          currentPrice: h.last_price,
          currentValue: (h.quantity ?? 0) * (h.last_price ?? h.average_price ?? 0),
          investedValue: (h.quantity ?? 0) * (h.average_price ?? 0),
          pnl: h.pnl,
          pnlPct: h.average_price > 0
            ? ((h.last_price - h.average_price) / h.average_price) * 100
            : undefined,
          dayChange: h.day_change,
          dayChangePct: h.day_change_percentage,
        });
      }

      for (const h of mfHoldings as any[]) {
        holdings.push({
          broker: "zerodha",
          tradingSymbol: h.tradingsymbol ?? h.trading_symbol ?? "",
          instrumentName: h.fund ?? h.tradingsymbol ?? "",
          assetClass: "mutual_fund",
          quantity: h.quantity ?? 0,
          avgPrice: h.average_price ?? 0,
          currentPrice: h.last_price,
          currentValue: (h.quantity ?? 0) * (h.last_price ?? h.average_price ?? 0),
          investedValue: (h.quantity ?? 0) * (h.average_price ?? 0),
          pnl: h.pnl,
          pnlPct: h.average_price > 0
            ? ((h.last_price - h.average_price) / h.average_price) * 100
            : undefined,
        });
      }
    } catch (err) {
      logger.error({ err }, "Failed to fetch Zerodha holdings");
    }
  }

  // Fetch from Groww (stocks only — no MF support yet)
  if (growwService.isAuthenticated()) {
    try {
      logger.info("Aggregator: fetching Groww holdings...");
      const growwRaw = await growwService.getHoldings();
      logger.info({ type: typeof growwRaw, isArray: Array.isArray(growwRaw) }, "Aggregator: Groww raw response type");

      // Groww MCP returns { result_timestamp, result: { holdings: [...] } }
      const growwHoldings = extractGrowwHoldings(growwRaw);
      logger.info({ count: growwHoldings.length }, "Aggregator: Groww holdings parsed");

      for (const h of growwHoldings) {
        const qty = h.quantity ?? 0;
        const avgPrice = h.average_price ?? 0;
        const investedValue = qty * avgPrice;
        const currentValue = parseIndianAmount(h.current_value) ?? investedValue;
        const currentPrice = qty > 0 ? currentValue / qty : avgPrice;
        const pnl = parseIndianAmount(h["p&l"]);
        const pnlPct = parsePercentage(h["p&l_percent"]);

        holdings.push({
          broker: "groww",
          tradingSymbol: h.trading_symbol ?? "",
          instrumentName: h.title ?? h.trading_symbol ?? "",
          assetClass: classifyInstrument(h.trading_symbol ?? ""),
          quantity: qty,
          avgPrice,
          currentPrice,
          currentValue,
          investedValue,
          pnl: pnl ?? undefined,
          pnlPct: pnlPct ?? undefined,
        });
      }
    } catch (err) {
      logger.error({ err }, "Failed to fetch Groww holdings");
    }
  }

  // Cross-broker duplicate detection: merge holdings of same stock across brokers
  return deduplicateCrossBroker(holdings);
}

function deduplicateCrossBroker(holdings: UnifiedHolding[]): UnifiedHolding[] {
  const symbolMap = new Map<string, UnifiedHolding[]>();

  for (const h of holdings) {
    const key = h.tradingSymbol.toUpperCase();
    const existing = symbolMap.get(key) ?? [];
    existing.push(h);
    symbolMap.set(key, existing);
  }

  const result: UnifiedHolding[] = [];

  for (const [, group] of symbolMap) {
    if (group.length === 1) {
      result.push(group[0]);
      continue;
    }

    // Multiple brokers hold the same instrument — merge into one consolidated entry
    const totalQuantity = group.reduce((sum, h) => sum + h.quantity, 0);
    const totalInvested = group.reduce((sum, h) => sum + h.investedValue, 0);
    const totalCurrentValue = group.reduce(
      (sum, h) => sum + (h.currentValue ?? h.investedValue),
      0,
    );
    const avgPrice = totalQuantity > 0 ? totalInvested / totalQuantity : 0;
    const latestPrice = group.find((h) => h.currentPrice != null)?.currentPrice;
    const totalPnl = totalCurrentValue - totalInvested;
    const totalDayChange = group.reduce((sum, h) => sum + (h.dayChange ?? 0), 0);
    const brokers = group.map((h) => h.broker).join("+") as any;

    result.push({
      broker: brokers,
      instrumentToken: group[0].instrumentToken,
      tradingSymbol: group[0].tradingSymbol,
      instrumentName: group[0].instrumentName,
      assetClass: group[0].assetClass,
      mfCategory: group[0].mfCategory,
      quantity: totalQuantity,
      avgPrice,
      currentPrice: latestPrice,
      currentValue: totalCurrentValue,
      investedValue: totalInvested,
      pnl: totalPnl,
      pnlPct: totalInvested > 0 ? (totalPnl / totalInvested) * 100 : undefined,
      dayChange: totalDayChange || undefined,
    });
  }

  return result;
}

/**
 * Extract the holdings array from Groww's nested response.
 * Groww MCP returns: { result: { holdings: [...] } } or just an array.
 */
function extractGrowwHoldings(raw: unknown): any[] {
  if (Array.isArray(raw)) return raw;
  if (raw && typeof raw === "object") {
    const obj = raw as any;
    // Shape: { result: { holdings: [...] } }
    if (Array.isArray(obj.result?.holdings)) return obj.result.holdings;
    // Shape: { holdings: [...] }
    if (Array.isArray(obj.holdings)) return obj.holdings;
  }
  return [];
}

/**
 * Parse Groww's formatted Indian amounts like "60.8 Thousands", "1.24 Lakhs", "5.3 Crores".
 */
function parseIndianAmount(value: unknown): number | null {
  if (typeof value === "number") return value;
  if (typeof value !== "string") return null;

  const cleaned = value.replace(/,/g, "").trim();
  const match = cleaned.match(/^(-?[\d.]+)\s*(Thousands?|Lakhs?|Crores?)?$/i);
  if (!match) {
    // Try plain number
    const num = Number(cleaned);
    return Number.isNaN(num) ? null : num;
  }

  const num = parseFloat(match[1]);
  const unit = (match[2] ?? "").toLowerCase();

  if (unit.startsWith("thousand")) return num * 1_000;
  if (unit.startsWith("lakh")) return num * 1_00_000;
  if (unit.startsWith("crore")) return num * 1_00_00_000;
  return num;
}

/**
 * Parse percentage strings like "-11.66%" or "5.3%".
 */
function parsePercentage(value: unknown): number | null {
  if (typeof value === "number") return value;
  if (typeof value !== "string") return null;
  const match = value.match(/^(-?[\d.]+)%?$/);
  if (!match) return null;
  return parseFloat(match[1]);
}

function classifyInstrument(symbol: string): AssetClass {
  const upper = symbol.toUpperCase();

  if (GOLD_INSTRUMENTS.has(upper) || upper.includes("GOLD") || upper.startsWith("SGB")) {
    return "gold";
  }
  if (SILVER_INSTRUMENTS.has(upper) || upper.includes("SILVER")) {
    return "silver";
  }

  // Default to value_stock for individual equities
  return "value_stock";
}
