import { zerodhaService } from "../mcp/zerodha.js";
import { growwService } from "../mcp/groww.js";
import { logger } from "../../middleware/logger.js";

export interface MarginData {
  availableCash: number;
  brokers: {
    zerodha?: { equity: number; commodity: number; total: number };
    groww?: { available: number };
  };
}

async function fetchZerodhaMargins(): Promise<MarginData["brokers"]["zerodha"] | null> {
  if (!zerodhaService.isAuthenticated()) return null;

  try {
    const raw = await zerodhaService.getMargins();
    if (!raw || typeof raw !== "object") return null;

    const data = raw as any;

    // Zerodha margins response shape: { equity: { available: { live_balance, ... }, net, ... }, commodity: { ... } }
    const equity =
      data.equity?.available?.live_balance ??
      data.equity?.available?.cash ??
      data.equity?.net ??
      0;
    const commodity =
      data.commodity?.available?.live_balance ??
      data.commodity?.available?.cash ??
      data.commodity?.net ??
      0;

    return { equity, commodity, total: equity + commodity };
  } catch (err) {
    logger.error({ err }, "Failed to fetch Zerodha margins");
    return null;
  }
}

async function fetchGrowwMargins(): Promise<MarginData["brokers"]["groww"] | null> {
  if (!growwService.isAuthenticated()) {
    logger.debug("Groww not authenticated — skipping margins");
    return null;
  }

  try {
    const raw = await growwService.getMargins();
    if (raw == null) return null;

    // If raw is a plain number, use it directly
    if (typeof raw === "number") return { available: raw };

    if (typeof raw === "object") {
      const data = raw as any;
      const available =
        data.available ?? data.equity ?? data.net ?? data.balance ?? data.cash ?? 0;
      return { available: typeof available === "number" ? available : 0 };
    }

    // Try parsing string as number
    if (typeof raw === "string") {
      const parsed = Number(raw);
      if (!Number.isNaN(parsed)) return { available: parsed };
    }

    return null;
  } catch (err) {
    logger.error({ err }, "Failed to fetch Groww margins");
    return null;
  }
}

/** Fetch available cash from all connected brokers */
export async function fetchAvailableCash(): Promise<MarginData | null> {
  const [zerodha, groww] = await Promise.all([
    fetchZerodhaMargins(),
    fetchGrowwMargins(),
  ]);

  if (!zerodha && !groww) {
    logger.debug("No brokers authenticated — cannot fetch margins");
    return null;
  }

  const brokers: MarginData["brokers"] = {};
  let total = 0;

  if (zerodha) {
    brokers.zerodha = zerodha;
    total += zerodha.total;
  }
  if (groww) {
    brokers.groww = groww;
    total += groww.available;
  }

  const result: MarginData = { availableCash: total, brokers };

  logger.info(
    { availableCash: result.availableCash, brokers: Object.keys(brokers) },
    "Fetched combined margins",
  );
  return result;
}
