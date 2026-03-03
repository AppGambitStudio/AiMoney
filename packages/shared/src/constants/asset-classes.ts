import type { AssetClass } from "../types/asset-class.js";

export const ASSET_CLASS_LABELS: Record<AssetClass, string> = {
  mutual_fund: "Mutual Funds",
  value_stock: "Value Stocks",
  gold: "Gold",
  silver: "Silver",
};

export const ASSET_CLASS_COLORS: Record<AssetClass, string> = {
  mutual_fund: "#1890ff",
  value_stock: "#52c41a",
  gold: "#faad14",
  silver: "#8c8c8c",
};

export const GOLD_INSTRUMENTS = new Set([
  "GOLDBEES",
  "GOLDCASE",
  "GOLD1",
  "SGBNOV28",
  "SGBMAY29",
  "SGBAUG29",
  "SGBFEB30",
]);

export const SILVER_INSTRUMENTS = new Set(["SILVERBEES", "SILVER1", "SILVERCASE"]);
