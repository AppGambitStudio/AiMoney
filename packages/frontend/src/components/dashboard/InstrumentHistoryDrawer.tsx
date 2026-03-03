import { useState, useMemo } from "react";
import { Drawer, Segmented, Empty, Spin, Typography, Space } from "antd";
import { LineChartOutlined } from "@ant-design/icons";
import { Line } from "@ant-design/charts";
import { useInstrumentHistory } from "../../api/portfolio";
import { usePrivacyMode } from "../../hooks/usePrivacyMode";

type Range = "1m" | "3m" | "6m" | "1y";

const RANGE_LABELS: Record<Range, string> = {
  "1m": "1M",
  "3m": "3M",
  "6m": "6M",
  "1y": "1Y",
};

function getFromDate(range: Range): string {
  const d = new Date();
  switch (range) {
    case "1m": d.setMonth(d.getMonth() - 1); break;
    case "3m": d.setMonth(d.getMonth() - 3); break;
    case "6m": d.setMonth(d.getMonth() - 6); break;
    case "1y": d.setFullYear(d.getFullYear() - 1); break;
  }
  return d.toISOString().split("T")[0];
}

interface Props {
  instrumentToken: string | null;
  instrumentName: string;
  onClose: () => void;
}

export function InstrumentHistoryDrawer({ instrumentToken, instrumentName, onClose }: Props) {
  const [range, setRange] = useState<Range>("1y");
  const { hidden } = usePrivacyMode();

  const from = useMemo(() => getFromDate(range), [range]);
  const to = useMemo(() => new Date().toISOString().split("T")[0], []);

  const { data, isLoading } = useInstrumentHistory(instrumentToken, from, to);
  const candles = data?.data ?? [];

  const chartData = useMemo(() => {
    if (hidden) return [];
    return candles.map((c) => ({
      date: typeof c.date === "string" ? c.date.split("T")[0] : c.date,
      price: c.close,
    }));
  }, [candles, hidden]);

  const config = useMemo(() => ({
    data: chartData,
    xField: "date",
    yField: "price",
    smooth: true,
    color: "#1890ff",
    xAxis: {
      tickCount: 6,
      label: {
        formatter: (v: string) => {
          const d = new Date(v);
          return `${d.getDate()}/${d.getMonth() + 1}`;
        },
      },
    },
    yAxis: {
      label: {
        formatter: (v: string) => `₹${Number(v).toLocaleString("en-IN")}`,
      },
    },
    tooltip: {
      formatter: (datum: any) => ({
        name: "Close",
        value: `₹${Number(datum.price).toLocaleString("en-IN", { maximumFractionDigits: 2 })}`,
      }),
    },
    height: 350,
  }), [chartData]);

  return (
    <Drawer
      title={
        <Space>
          <LineChartOutlined />
          <span>{instrumentName} — Price History</span>
        </Space>
      }
      open={!!instrumentToken}
      onClose={onClose}
      width={600}
    >
      <div style={{ marginBottom: 16 }}>
        <Segmented
          options={Object.entries(RANGE_LABELS).map(([value, label]) => ({ value, label }))}
          value={range}
          onChange={(v) => setRange(v as Range)}
        />
      </div>

      {isLoading ? (
        <div style={{ textAlign: "center", padding: 64 }}>
          <Spin size="large" />
          <Typography.Paragraph type="secondary" style={{ marginTop: 16 }}>
            Loading price history...
          </Typography.Paragraph>
        </div>
      ) : hidden ? (
        <Empty description="Price chart hidden in privacy mode" />
      ) : chartData.length < 2 ? (
        <Empty description="Not enough data for this instrument. Historical data may not be available for mutual funds." />
      ) : (
        <Line {...config} />
      )}
    </Drawer>
  );
}
