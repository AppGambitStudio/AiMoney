import { eq, desc, isNotNull } from "drizzle-orm";
import { callLlm } from "../llm/router.js";
import { PERSONALIZED_INSIGHTS_SYSTEM } from "../llm/prompts.js";
import { parseLlmJson } from "../llm/utils.js";
import { db } from "../../config/database.js";
import { investors, portfolioSnapshots, holdings, targetAllocations, newsEvents, investorInsights } from "../../db/schema/index.js";
import { logger } from "../../middleware/logger.js";
import type { PersonalizedInsight } from "@aimoney/shared";

/** Get the latest ready insights for an investor */
export async function getLatestInsights(investorId: string): Promise<{ insights: PersonalizedInsight | null; status: string; error?: string }> {
  const row = await db
    .select()
    .from(investorInsights)
    .where(eq(investorInsights.investorId, investorId))
    .orderBy(desc(investorInsights.createdAt))
    .limit(1)
    .then((rows) => rows[0]);

  if (!row) return { insights: null, status: "none" };

  if (row.status === "ready") {
    return { insights: row.insights as PersonalizedInsight, status: "ready" };
  }

  return { insights: null, status: row.status, error: row.error ?? undefined };
}

/** Start async insights generation — returns immediately */
export async function startInsightsGeneration(investorId: string): Promise<{ id: string; status: string }> {
  // Check if already generating
  const existing = await db
    .select()
    .from(investorInsights)
    .where(eq(investorInsights.investorId, investorId))
    .orderBy(desc(investorInsights.createdAt))
    .limit(1)
    .then((rows) => rows[0]);

  if (existing?.status === "generating") {
    return { id: existing.id, status: "generating" };
  }

  // Create a pending row
  const [row] = await db.insert(investorInsights).values({
    investorId,
    insights: {},
    status: "generating",
  }).returning();

  // Fire and forget — run in background
  runInsightsGeneration(row.id, investorId).catch((err) => {
    logger.error({ err, investorId }, "Background insights generation failed");
    db.update(investorInsights)
      .set({ status: "failed", error: err.message })
      .where(eq(investorInsights.id, row.id))
      .catch(() => {});
  });

  return { id: row.id, status: "generating" };
}

async function runInsightsGeneration(rowId: string, investorId: string) {
  logger.info({ investorId, rowId }, "Starting background insights generation");

  // 1. Fetch investor profile
  const investor = await db.query.investors.findFirst({
    where: eq(investors.id, investorId),
  });
  if (!investor) throw new Error("Investor not found");

  // 2. Fetch latest portfolio snapshot + holdings
  const latestSnapshot = await db.query.portfolioSnapshots.findFirst({
    where: eq(portfolioSnapshots.investorId, investorId),
    orderBy: [desc(portfolioSnapshots.snapshotDate)],
  });

  let holdingsList: any[] = [];
  if (latestSnapshot) {
    holdingsList = await db.query.holdings.findMany({
      where: eq(holdings.snapshotId, latestSnapshot.id),
    });
  }

  // 3. Fetch target allocations
  const targets = await db.query.targetAllocations.findMany({
    where: eq(targetAllocations.investorId, investorId),
  });

  // 4. Fetch recent analyzed news (high/medium impact)
  const recentNews = await db
    .select()
    .from(newsEvents)
    .where(isNotNull(newsEvents.analyzedAt))
    .orderBy(desc(newsEvents.publishedAt))
    .limit(20);

  const relevantNews = recentNews.filter(
    (n) => n.sentiment && (n.impactLevel === "high" || n.impactLevel === "medium"),
  );

  // 5. Build context for LLM
  const profile = investor.profileConfig as any;
  const holdingsSummary = holdingsList.map((h) => ({
    name: h.instrumentName,
    symbol: h.tradingSymbol,
    assetClass: h.assetClass,
    currentValue: h.currentValue,
    pnl: h.pnl,
    pnlPct: h.pnlPct,
  }));

  const allocationActual = latestSnapshot?.allocationBreakdown ?? {};
  const allocationTargets = targets.map((t) => ({
    assetClass: t.assetClass,
    targetPct: t.targetPct,
    criticalDriftPct: t.criticalDriftPct,
  }));

  const newsSummary = relevantNews.slice(0, 15).map((n) => ({
    title: n.title,
    sentiment: n.sentiment,
    impactLevel: n.impactLevel,
    affectedAssets: n.affectedAssets,
    summary: n.summary?.slice(0, 200),
    decisionFactors: n.decisionFactors,
  }));

  const userMessage = JSON.stringify({
    investorProfile: {
      name: profile?.personal?.name,
      age: profile?.personal?.age,
      riskAppetite: profile?.riskAppetite,
      investmentPhilosophy: profile?.investmentPhilosophy,
      goals: profile?.goals,
      excludedSectors: profile?.excludedSectors,
      monthlySurplus: profile?.savings?.monthlySurplus,
    },
    portfolio: {
      totalValue: latestSnapshot?.totalValue,
      totalInvested: latestSnapshot?.totalInvested,
      totalPnl: latestSnapshot?.totalPnl,
      totalPnlPct: latestSnapshot?.totalPnlPct,
      allocationActual,
      allocationTargets,
      holdings: holdingsSummary,
    },
    recentNews: newsSummary,
  });

  logger.info({ investorId, newsCount: newsSummary.length, holdingsCount: holdingsSummary.length }, "Calling LLM for personalized insights");

  const response = await callLlm("personalized_insights", PERSONALIZED_INSIGHTS_SYSTEM, userMessage, {
    maxTokens: 8192,
    temperature: 0.4,
    reasoningEffort: "low",
  });

  const parsed = parseLlmJson(response.content);

  if (!parsed || !parsed.dos || !parsed.donts) {
    const errorDetail = `content=${response.content.length}chars, parsed=${parsed ? JSON.stringify(Object.keys(parsed)) : "null"}, preview=${response.content.slice(0, 200)}`;
    logger.warn({ errorDetail }, "Invalid insights response from LLM");

    await db.update(investorInsights)
      .set({ status: "failed", error: `LLM returned invalid format: ${errorDetail.slice(0, 500)}` })
      .where(eq(investorInsights.id, rowId));
    return;
  }

  const insights: PersonalizedInsight = {
    dos: (parsed.dos ?? []).slice(0, 5),
    donts: (parsed.donts ?? []).slice(0, 5),
    summary: parsed.summary ?? "",
    generatedAt: new Date().toISOString(),
  };

  await db.update(investorInsights)
    .set({
      insights,
      status: "ready",
      completedAt: new Date(),
    })
    .where(eq(investorInsights.id, rowId));

  logger.info({ investorId, dos: insights.dos.length, donts: insights.donts.length }, "Personalized insights generated successfully");
}
