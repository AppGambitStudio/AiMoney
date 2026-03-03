import Parser from "rss-parser";
import { env } from "../../config/env.js";
import { logger } from "../../middleware/logger.js";
import { NEWS_SOURCES, type NewsSourceConfig } from "./types.js";

const rssParser = new Parser();

interface RawArticle {
  title: string;
  source: string;
  url?: string;
  publishedAt: Date;
  content?: string;
}

export async function fetchNewsFromAllSources(): Promise<RawArticle[]> {
  const articles: RawArticle[] = [];

  for (const source of NEWS_SOURCES) {
    try {
      if (source.type === "rss") {
        const rssArticles = await fetchRss(source);
        articles.push(...rssArticles);
      } else if (source.type === "api" && source.name === "alpha_vantage") {
        const avArticles = await fetchAlphaVantageNews();
        articles.push(...avArticles);
      }
    } catch (err) {
      logger.error({ source: source.name, err }, "Failed to fetch news");
    }
  }

  // Deduplicate by URL
  const seen = new Set<string>();
  const unique = articles.filter((a) => {
    if (!a.url || seen.has(a.url)) return false;
    seen.add(a.url);
    return true;
  });

  logger.info({ totalFetched: articles.length, unique: unique.length }, "News fetch complete");
  return unique;
}

async function fetchRss(source: NewsSourceConfig): Promise<RawArticle[]> {
  const feed = await rssParser.parseURL(source.url);

  return (feed.items ?? []).slice(0, 20).map((item) => ({
    title: item.title ?? "Untitled",
    source: source.name,
    url: item.link,
    publishedAt: item.pubDate ? new Date(item.pubDate) : new Date(),
    content: item.contentSnippet ?? item.content,
  }));
}

async function fetchAlphaVantageNews(): Promise<RawArticle[]> {
  if (!env.ALPHA_VANTAGE_API_KEY) return [];

  const url = `https://www.alphavantage.co/query?function=NEWS_SENTIMENT&topics=financial_markets&apikey=${env.ALPHA_VANTAGE_API_KEY}`;

  try {
    const response = await fetch(url);
    const data = (await response.json()) as any;

    if (!data.feed) return [];

    return data.feed.slice(0, 20).map((item: any) => ({
      title: item.title,
      source: "alpha_vantage",
      url: item.url,
      publishedAt: new Date(item.time_published?.replace(/(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})/, "$1-$2-$3T$4:$5:$6") ?? Date.now()),
      content: item.summary,
    }));
  } catch (err) {
    logger.error({ err }, "Alpha Vantage news fetch failed");
    return [];
  }
}
