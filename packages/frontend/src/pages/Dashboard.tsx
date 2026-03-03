import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Col, Row, Typography, Empty, Button, Tooltip, message } from "antd";
import { SyncOutlined, EyeOutlined, EyeInvisibleOutlined, ThunderboltOutlined } from "@ant-design/icons";
import type { AssetClass, HistoryRange } from "@aimoney/shared";
import { PortfolioSummary } from "../components/dashboard/PortfolioSummary";
import { PortfolioHistoryChart } from "../components/dashboard/PortfolioHistoryChart";
import { GoalProgressTracker } from "../components/dashboard/GoalProgressTracker";
import { AssetClassPie } from "../components/dashboard/AssetClassPie";
import { DriftIndicator } from "../components/dashboard/DriftIndicator";
import { RebalancingAdvisor } from "../components/dashboard/RebalancingAdvisor";
import { HoldingsTable, type Holding } from "../components/dashboard/HoldingsTable";
import { InstrumentHistoryDrawer } from "../components/dashboard/InstrumentHistoryDrawer";
import { TrendingNews } from "../components/dashboard/TrendingNews";
import { Loading } from "../components/common/Loading";
import { usePortfolioCurrent, usePortfolioDrift, usePortfolioSync, usePortfolioHistory, useGoalProgress, useRebalanceRecommendation, useGenerateRebalance, useAccountMargins, useLtpRefresh } from "../api/portfolio";
import { useNewsFeed } from "../api/news";
import { useInvestorId } from "../hooks/useInvestorId";
import { usePrivacyMode } from "../hooks/usePrivacyMode";

export function Dashboard() {
  const queryClient = useQueryClient();
  const { investorId } = useInvestorId();
  const { hidden, toggle } = usePrivacyMode();
  const { data: portfolioData, isLoading: portfolioLoading } = usePortfolioCurrent(investorId);
  const { data: driftData } = usePortfolioDrift(investorId);
  const { data: newsData, isLoading: newsLoading } = useNewsFeed(50);
  const syncMutation = usePortfolioSync(investorId);

  // State
  const [historyRange, setHistoryRange] = useState<HistoryRange>("1y");
  const [selectedHolding, setSelectedHolding] = useState<Holding | null>(null);
  const { data: historyData, isLoading: historyLoading } = usePortfolioHistory(investorId, historyRange);
  const { data: goalsData, isLoading: goalsLoading, isFetching: goalsFetching } = useGoalProgress(investorId);
  const { data: rebalanceData } = useRebalanceRecommendation(investorId);
  const generateRebalanceMutation = useGenerateRebalance(investorId);
  const { data: marginsData } = useAccountMargins();
  const ltpRefreshMutation = useLtpRefresh(investorId);

  if (!investorId) {
    return (
      <div>
        <Typography.Title level={3}>Welcome to AIMoney</Typography.Title>
        <Empty
          description={
            <Typography.Text>
              Set up your investor profile to get started. Go to{" "}
              <Typography.Link href="/profile">Investor Profile</Typography.Link> to begin.
            </Typography.Text>
          }
        >
          <Button type="primary" href="/profile">
            Setup Investor Profile
          </Button>
        </Empty>

        <TrendingNews articles={newsData?.data ?? []} loading={newsLoading} />
      </div>
    );
  }

  if (portfolioLoading) return <Loading />;

  const snapshot = portfolioData?.data?.snapshot;
  const holdings = portfolioData?.data?.holdings ?? [];
  const drift = driftData?.data ?? [];
  const news = newsData?.data ?? [];

  const allocation = snapshot?.allocationBreakdown
    ? Object.entries(snapshot.allocationBreakdown).map(
        ([assetClass, data]: [string, { value: number; pct: number }]) => ({
          assetClass: assetClass as AssetClass,
          value: data.value ?? 0,
          pct: data.pct ?? 0,
        }),
      )
    : [];

  return (
    <div>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 16 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
          <Typography.Title level={3} style={{ margin: 0 }}>
            Portfolio Dashboard
          </Typography.Title>
          <Tooltip title={hidden ? "Show numbers" : "Hide numbers"}>
            <Button
              type="text"
              icon={hidden ? <EyeInvisibleOutlined /> : <EyeOutlined />}
              onClick={toggle}
              size="small"
            />
          </Tooltip>
        </div>
        <div style={{ display: "flex", gap: 8 }}>
          <Tooltip title="Quick price refresh from Zerodha (no full sync)">
            <Button
              icon={<ThunderboltOutlined />}
              onClick={() => ltpRefreshMutation.mutate()}
              loading={ltpRefreshMutation.isPending}
            >
              Refresh Prices
            </Button>
          </Tooltip>
          <Button
            icon={<SyncOutlined />}
            onClick={() => syncMutation.mutate()}
            loading={syncMutation.isPending}
          >
            Sync Portfolio
          </Button>
        </div>
      </div>

      {snapshot ? (
        <>
          <PortfolioSummary
            totalValue={snapshot.totalValue}
            totalInvested={snapshot.totalInvested}
            totalPnl={snapshot.totalPnl}
            totalPnlPct={snapshot.totalPnlPct}
            dayChange={snapshot.dayChange}
            dayChangePct={snapshot.dayChangePct}
            availableCash={marginsData?.data?.availableCash}
            xirr={snapshot.xirr ?? undefined}
          />

          <div style={{ marginTop: 16 }}>
            <PortfolioHistoryChart
              data={historyData?.data ?? []}
              loading={historyLoading}
              range={historyRange}
              onRangeChange={setHistoryRange}
            />
          </div>

          <div style={{ marginTop: 16 }}>
            <GoalProgressTracker
              goals={goalsData?.data?.goals ?? []}
              assumedGrowthRate={goalsData?.data?.assumedGrowthRate ?? 0.12}
              loading={goalsLoading}
              onRefresh={() => queryClient.invalidateQueries({ queryKey: ["portfolio", "goals", investorId] })}
              isRefreshing={goalsFetching}
            />
          </div>

          <Row gutter={16} style={{ marginTop: 16 }}>
            <Col xs={24} lg={12}>
              <AssetClassPie data={allocation} />
            </Col>
            <Col xs={24} lg={12}>
              <DriftIndicator driftData={drift} />
            </Col>
          </Row>

          <div style={{ marginTop: 16 }}>
            <RebalancingAdvisor
              actions={rebalanceData?.data?.actions ?? null}
              llmAdvice={rebalanceData?.data?.llmAdvice ?? null}
              status={rebalanceData?.data?.status ?? "none"}
              onGenerate={() => {
                generateRebalanceMutation.mutate(undefined, {
                  onSuccess: () => message.info("Rebalance analysis started — results will appear shortly"),
                  onError: (err) => message.error(`Failed: ${err.message}`),
                });
              }}
              isTriggering={generateRebalanceMutation.isPending}
            />
          </div>

          <HoldingsTable holdings={holdings} onRowClick={setSelectedHolding} />
        </>
      ) : (
        <Empty description="No portfolio data yet. Click 'Sync Portfolio' after connecting your brokers." />
      )}

      <TrendingNews articles={news} loading={newsLoading} />

      <InstrumentHistoryDrawer
        instrumentToken={selectedHolding?.instrumentToken ?? null}
        instrumentName={selectedHolding?.instrumentName ?? ""}
        onClose={() => setSelectedHolding(null)}
      />
    </div>
  );
}
