import { Card, Segmented, Empty } from "antd";
import { Line } from "@ant-design/charts";
import { usePrivacyMode } from "../../hooks/usePrivacyMode";
import type { PortfolioHistoryPoint, HistoryRange } from "@aimoney/shared";

interface Props {
  data: PortfolioHistoryPoint[];
  loading?: boolean;
  range: HistoryRange;
  onRangeChange: (range: HistoryRange) => void;
}

function formatAxisValue(v: string | number, hidden: boolean): string {
  if (hidden) return "****";
  const num = Number(v);
  if (num >= 10000000) return `${(num / 10000000).toFixed(1)}Cr`;
  if (num >= 100000) return `${(num / 100000).toFixed(1)}L`;
  if (num >= 1000) return `${(num / 1000).toFixed(0)}K`;
  return String(num);
}

function formatInr(value: number): string {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(value);
}

export function PortfolioHistoryChart({ data, loading, range, onRangeChange }: Props) {
  const { hidden } = usePrivacyMode();

  const chartData = data.flatMap((point) => {
    const label = new Date(point.date).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "2-digit" });
    return [
      { date: label, value: hidden ? 0 : point.totalValue, series: "Portfolio Value" },
      { date: label, value: hidden ? 0 : point.totalInvested, series: "Total Invested" },
    ];
  });

  const config = {
    data: chartData,
    xField: "date",
    yField: "value",
    colorField: "series",
    color: ["#1890ff", "#8c8c8c"],
    smooth: true,
    axis: {
      y: {
        labelFormatter: (v: number) => formatAxisValue(v, hidden),
      },
    },
    tooltip: {
      items: [
        {
          channel: "y",
          valueFormatter: (v: number) => (hidden ? "****" : formatInr(v)),
        },
      ],
    },
    legend: { position: "top" as const },
  };

  return (
    <Card
      title="Portfolio Performance"
      extra={
        <Segmented
          value={range}
          onChange={(val) => onRangeChange(val as HistoryRange)}
          options={[
            { label: "1M", value: "1m" },
            { label: "3M", value: "3m" },
            { label: "6M", value: "6m" },
            { label: "1Y", value: "1y" },
            { label: "All", value: "all" },
          ]}
          size="small"
        />
      }
      loading={loading}
    >
      {data.length >= 2 ? (
        <Line {...config} height={300} />
      ) : (
        <Empty description="Need at least 2 portfolio snapshots to show history. Sync your portfolio daily." />
      )}
    </Card>
  );
}
