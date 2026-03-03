import { eq, desc } from "drizzle-orm";
import { db } from "../../config/database.js";
import {
  investors,
  portfolioSnapshots,
  holdings,
  targetAllocations,
  rebalanceRecommendations,
} from "../../db/schema/index.js";
import { generateRebalanceActions } from "./drift.js";
import { computeAllocationBreakdown, computeDriftReport } from "../finance/metrics.js";
import { callLlm } from "../llm/router.js";
import { REBALANCE_SYSTEM } from "../llm/prompts.js";
import { parseLlmJson } from "../llm/utils.js";
import { logger } from "../../middleware/logger.js";
import type { InvestorProfile } from "@aimoney/shared";

/** Get the latest rebalance recommendation for an investor */
export async function getLatestRebalanceRec(investorId: string) {
  const row = await db
    .select()
    .from(rebalanceRecommendations)
    .where(eq(rebalanceRecommendations.investorId, investorId))
    .orderBy(desc(rebalanceRecommendations.createdAt))
    .limit(1)
    .then((rows) => rows[0]);

  if (!row) return { actions: null, llmAdvice: null, status: "none" };

  return {
    actions: row.actions,
    llmAdvice: row.status === "ready" ? row.llmAdvice : null,
    status: row.status,
    error: row.error ?? undefined,
    createdAt: row.createdAt.toISOString(),
  };
}

/** Start async rebalance recommendation generation */
export async function startRebalanceGeneration(investorId: string) {
  // Check if already generating
  const existing = await db
    .select()
    .from(rebalanceRecommendations)
    .where(eq(rebalanceRecommendations.investorId, investorId))
    .orderBy(desc(rebalanceRecommendations.createdAt))
    .limit(1)
    .then((rows) => rows[0]);

  if (existing?.status === "generating") {
    return { id: existing.id, status: "generating", actions: existing.actions };
  }

  // Fetch investor profile
  const investor = await db.query.investors.findFirst({
    where: eq(investors.id, investorId),
  });
  if (!investor) throw new Error("Investor not found");

  // Fetch latest snapshot
  const latestSnapshot = await db.query.portfolioSnapshots.findFirst({
    where: eq(portfolioSnapshots.investorId, investorId),
    orderBy: [desc(portfolioSnapshots.snapshotDate)],
  });
  if (!latestSnapshot) throw new Error("No portfolio snapshot found. Sync your portfolio first.");

  // Fetch targets
  const targets = await db.query.targetAllocations.findMany({
    where: eq(targetAllocations.investorId, investorId),
  });

  const profile = investor.profileConfig as InvestorProfile;
  const monthlySurplus = profile?.savings?.monthlySurplus ?? 0;

  // Compute fresh drift report
  const snapshotHoldings = await db.query.holdings.findMany({
    where: eq(holdings.snapshotId, latestSnapshot.id),
  });
  const allocation = computeAllocationBreakdown(snapshotHoldings as any);
  const driftReport = computeDriftReport(
    allocation,
    targets.map((t) => ({
      assetClass: t.assetClass as any,
      targetPct: t.targetPct,
      criticalDriftPct: t.criticalDriftPct,
    })),
  );

  // Rule-based actions (instant)
  const actions = generateRebalanceActions(driftReport, monthlySurplus);

  // Persist with rule-based actions
  const [row] = await db
    .insert(rebalanceRecommendations)
    .values({
      investorId,
      actions,
      status: "generating",
      monthlySurplus,
      snapshotDate: latestSnapshot.snapshotDate,
    })
    .returning();

  // Fire-and-forget LLM enhancement
  runLlmEnhancement(row.id, investorId, actions, driftReport, profile, latestSnapshot).catch(
    (err) => {
      logger.error({ err, investorId }, "Background rebalance LLM generation failed");
      db.update(rebalanceRecommendations)
        .set({ status: "failed", error: err.message })
        .where(eq(rebalanceRecommendations.id, row.id))
        .catch(() => {});
    },
  );

  return { id: row.id, status: "generating", actions };
}

async function runLlmEnhancement(
  rowId: string,
  investorId: string,
  actions: any[],
  driftReport: any[],
  profile: InvestorProfile,
  snapshot: any,
) {
  logger.info({ investorId, rowId }, "Starting background rebalance LLM enhancement");

  const userMessage = JSON.stringify({
    investorProfile: {
      riskAppetite: profile?.riskAppetite,
      investmentPhilosophy: profile?.investmentPhilosophy,
      goals: profile?.goals,
      monthlySurplus: profile?.savings?.monthlySurplus,
      rebalancingRules: profile?.rebalancingRules,
    },
    currentPortfolio: {
      totalValue: snapshot.totalValue,
      totalInvested: snapshot.totalInvested,
      totalPnlPct: snapshot.totalPnlPct,
    },
    driftReport,
    ruleBasedActions: actions,
    currentDate: new Date().toISOString().split("T")[0],
  });

  const response = await callLlm("rebalance_recommendation", REBALANCE_SYSTEM, userMessage, {
    maxTokens: 4096,
    temperature: 0.3,
    reasoningEffort: "low",
  });

  const parsed = parseLlmJson(response.content);

  if (!parsed) {
    const errorDetail = `content=${response.content.length}chars, preview=${response.content.slice(0, 200)}`;
    logger.warn({ errorDetail }, "Invalid rebalance response from LLM");
    await db.update(rebalanceRecommendations)
      .set({ status: "failed", error: `LLM returned invalid format: ${errorDetail.slice(0, 500)}` })
      .where(eq(rebalanceRecommendations.id, rowId));
    return;
  }

  await db.update(rebalanceRecommendations)
    .set({
      llmAdvice: parsed,
      status: "ready",
      completedAt: new Date(),
    })
    .where(eq(rebalanceRecommendations.id, rowId));

  logger.info({ investorId }, "Rebalance recommendation with LLM advice ready");
}
