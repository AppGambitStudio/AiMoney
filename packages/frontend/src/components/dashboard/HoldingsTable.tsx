import { Card, Table, Tag, Typography, Tooltip } from "antd";
import type { ColumnsType } from "antd/es/table";
import { LineChartOutlined } from "@ant-design/icons";
import { ASSET_CLASS_LABELS, type AssetClass } from "@aimoney/shared";
import { usePrivacyMode } from "../../hooks/usePrivacyMode";

export interface Holding {
  id: string;
  broker: string;
  instrumentToken?: string;
  tradingSymbol: string;
  instrumentName: string;
  assetClass: AssetClass;
  quantity: number;
  avgPrice: number;
  currentPrice?: number;
  currentValue?: number;
  investedValue: number;
  pnl?: number;
  pnlPct?: number;
}

interface Props {
  holdings: Holding[];
  loading?: boolean;
  onRowClick?: (holding: Holding) => void;
}

function formatInr(value: number): string {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(value);
}

const MASK = "****";

const assetClassColors: Record<AssetClass, string> = {
  mutual_fund: "blue",
  value_stock: "green",
  gold: "gold",
  silver: "default",
};

const brokerColors: Record<string, string> = {
  zerodha: "orange",
  groww: "green",
};

export function HoldingsTable({ holdings, loading, onRowClick }: Props) {
  const { hidden } = usePrivacyMode();

  const maskedInr = (v: number) => (hidden ? `₹${MASK}` : formatInr(v));

  const columns: ColumnsType<Holding> = [
    {
      title: "Instrument",
      dataIndex: "instrumentName",
      key: "instrumentName",
      render: (name: string, record) => (
        <div>
          <Typography.Text strong>{name}</Typography.Text>
          {record.instrumentToken && onRowClick && (
            <Tooltip title="View price chart">
              <LineChartOutlined style={{ marginLeft: 6, color: "#1890ff", fontSize: 12 }} />
            </Tooltip>
          )}
          <br />
          <Typography.Text type="secondary" style={{ fontSize: 12 }}>
            {record.tradingSymbol}
          </Typography.Text>
        </div>
      ),
    },
    {
      title: "Type",
      dataIndex: "assetClass",
      key: "assetClass",
      render: (ac: AssetClass) => (
        <Tag color={assetClassColors[ac]}>{ASSET_CLASS_LABELS[ac]}</Tag>
      ),
      filters: Object.entries(ASSET_CLASS_LABELS).map(([value, text]) => ({ text, value })),
      onFilter: (value, record) => record.assetClass === value,
    },
    {
      title: "Source",
      dataIndex: "broker",
      key: "broker",
      width: 100,
      render: (broker: string) => {
        if (broker.includes("+")) {
          return broker.split("+").map((b) => (
            <Tag key={b} color={brokerColors[b] ?? "default"} style={{ fontSize: 11 }}>
              {b.charAt(0).toUpperCase() + b.slice(1)}
            </Tag>
          ));
        }
        return <Tag color={brokerColors[broker] ?? "default"} style={{ fontSize: 11 }}>{broker.charAt(0).toUpperCase() + broker.slice(1)}</Tag>;
      },
      filters: [
        { text: "Zerodha", value: "zerodha" },
        { text: "Groww", value: "groww" },
      ],
      onFilter: (value, record) => record.broker.includes(value as string),
    },
    {
      title: "Qty",
      dataIndex: "quantity",
      key: "quantity",
      align: "right",
      render: (v: number) => (hidden ? MASK : v.toFixed(v % 1 === 0 ? 0 : 3)),
    },
    {
      title: "Avg Price",
      dataIndex: "avgPrice",
      key: "avgPrice",
      align: "right",
      render: (v: number) => maskedInr(v),
    },
    {
      title: "Current Value",
      dataIndex: "currentValue",
      key: "currentValue",
      align: "right",
      sorter: (a, b) => (a.currentValue ?? 0) - (b.currentValue ?? 0),
      render: (v?: number) => (v != null ? maskedInr(v) : "-"),
    },
    {
      title: "P&L",
      dataIndex: "pnl",
      key: "pnl",
      align: "right",
      sorter: (a, b) => (a.pnl ?? 0) - (b.pnl ?? 0),
      render: (pnl?: number, record?: Holding) => {
        if (pnl == null) return "-";
        if (hidden) return `₹${MASK}`;
        const color = pnl >= 0 ? "#3f8600" : "#cf1322";
        return (
          <Typography.Text style={{ color }}>
            {formatInr(pnl)} ({record?.pnlPct?.toFixed(2) ?? 0}%)
          </Typography.Text>
        );
      },
    },
  ];

  return (
    <Card title="Holdings" style={{ marginTop: 16 }}>
      <Table
        columns={columns}
        dataSource={holdings}
        rowKey="id"
        loading={loading}
        pagination={{ pageSize: 20 }}
        size="small"
        scroll={{ x: 800 }}
        onRow={(record) => ({
          onClick: () => record.instrumentToken && onRowClick?.(record),
          style: record.instrumentToken && onRowClick ? { cursor: "pointer" } : undefined,
        })}
      />
    </Card>
  );
}
