export interface NewsSourceConfig {
  name: string;
  type: "api" | "rss";
  url: string;
  apiKey?: string;
  refreshIntervalMs: number;
}

export const NEWS_SOURCES: NewsSourceConfig[] = [
  {
    name: "alpha_vantage",
    type: "api",
    url: "https://www.alphavantage.co/query",
    refreshIntervalMs: 4 * 60 * 60 * 1000, // 4 hours
  },
  {
    name: "moneycontrol",
    type: "rss",
    url: "https://www.moneycontrol.com/rss/marketreports.xml",
    refreshIntervalMs: 2 * 60 * 60 * 1000, // 2 hours
  },
  {
    name: "economic_times",
    type: "rss",
    url: "https://economictimes.indiatimes.com/markets/rssfeeds/1977021501.cms",
    refreshIntervalMs: 2 * 60 * 60 * 1000,
  },
  {
    name: "livemint",
    type: "rss",
    url: "https://www.livemint.com/rss/markets",
    refreshIntervalMs: 2 * 60 * 60 * 1000,
  },
];
