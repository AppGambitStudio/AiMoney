import { Card } from "antd";
import { Pie } from "@ant-design/charts";
import { ASSET_CLASS_LABELS, ASSET_CLASS_COLORS, type AssetClass } from "@aimoney/shared";

interface AllocationItem {
  assetClass: AssetClass;
  value: number;
  pct: number;
}

interface Props {
  data: AllocationItem[];
}

export function AssetClassPie({ data }: Props) {
  const chartData = data.map((item) => ({
    type: ASSET_CLASS_LABELS[item.assetClass] ?? item.assetClass,
    value: item.pct,
    color: ASSET_CLASS_COLORS[item.assetClass],
  }));

  const config = {
    data: chartData,
    angleField: "value",
    colorField: "type",
    radius: 0.8,
    innerRadius: 0.6,
    label: {
      text: (d: { type: string; value: number }) => `${d.type}\n${d.value.toFixed(1)}%`,
      position: "outside" as const,
    },
    legend: {
      position: "bottom" as const,
    },
    interaction: {
      elementHighlight: true,
    },
  };

  return (
    <Card title="Asset Class Allocation" style={{ height: "100%" }}>
      <Pie {...config} />
    </Card>
  );
}
