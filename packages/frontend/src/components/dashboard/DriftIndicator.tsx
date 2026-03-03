import { Card, Progress, Space, Tag, Typography } from "antd";
import { ASSET_CLASS_LABELS, type AssetClass } from "@aimoney/shared";

interface DriftItem {
  assetClass: AssetClass;
  targetPct: number;
  actualPct: number;
  driftPct: number;
  isOverweight: boolean;
  isCritical: boolean;
}

interface Props {
  driftData: DriftItem[];
}

export function DriftIndicator({ driftData }: Props) {
  return (
    <Card title="Allocation Drift" style={{ height: "100%" }}>
      <Space direction="vertical" style={{ width: "100%" }} size="middle">
        {driftData.map((item) => (
          <div key={item.assetClass}>
            <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 4 }}>
              <Typography.Text strong>
                {ASSET_CLASS_LABELS[item.assetClass]}
              </Typography.Text>
              <Space>
                <Typography.Text type="secondary">
                  Target: {item.targetPct}%
                </Typography.Text>
                <Typography.Text>Actual: {item.actualPct.toFixed(1)}%</Typography.Text>
                <Tag color={item.isCritical ? "red" : Math.abs(item.driftPct) > 3 ? "orange" : "green"}>
                  {item.driftPct > 0 ? "+" : ""}
                  {item.driftPct.toFixed(1)}%
                </Tag>
              </Space>
            </div>
            <Progress
              percent={item.actualPct}
              success={{ percent: item.targetPct }}
              showInfo={false}
              strokeColor={item.isCritical ? "#ff4d4f" : "#1890ff"}
            />
          </div>
        ))}
      </Space>
    </Card>
  );
}
