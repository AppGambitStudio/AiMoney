import { Card, Progress, Tag, Typography, Space, Row, Col, Tooltip, Empty, Button } from "antd";
import {
  CheckCircleOutlined,
  WarningOutlined,
  ClockCircleOutlined,
  RiseOutlined,
  ReloadOutlined,
} from "@ant-design/icons";
import { usePrivacyMode } from "../../hooks/usePrivacyMode";
import type { GoalProgressItem } from "@aimoney/shared";

interface Props {
  goals: GoalProgressItem[];
  assumedGrowthRate: number;
  loading?: boolean;
  onRefresh?: () => void;
  isRefreshing?: boolean;
}

function formatCompact(value: number): string {
  if (value >= 10000000) return `\u20B9${(value / 10000000).toFixed(1)} Cr`;
  if (value >= 100000) return `\u20B9${(value / 100000).toFixed(1)} L`;
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(value);
}

const priorityColors: Record<string, string> = {
  critical: "red",
  important: "orange",
  aspirational: "blue",
};

export function GoalProgressTracker({ goals, assumedGrowthRate, loading, onRefresh, isRefreshing }: Props) {
  const { hidden } = usePrivacyMode();
  const MASK = "****";

  if (!loading && goals.length === 0) {
    return (
      <Card title={<Space><RiseOutlined /><span>Goal Progress</span></Space>}>
        <Empty description="No financial goals set. Update your Investor Profile to add goals." />
      </Card>
    );
  }

  return (
    <Card
      title={
        <Space>
          <RiseOutlined />
          <span>Goal Progress Tracker</span>
        </Space>
      }
      extra={
        <Space>
          <Tooltip title={`Projected using ${(assumedGrowthRate * 100).toFixed(0)}% annual growth rate`}>
            <Typography.Text type="secondary" style={{ fontSize: 12 }}>
              Growth: {(assumedGrowthRate * 100).toFixed(0)}% p.a.
            </Typography.Text>
          </Tooltip>
          {onRefresh && (
            <Button
              type="text"
              size="small"
              icon={<ReloadOutlined spin={isRefreshing} />}
              onClick={onRefresh}
              disabled={isRefreshing}
            >
              {isRefreshing ? "" : "Re-run"}
            </Button>
          )}
        </Space>
      }
      loading={loading}
    >
      <Space direction="vertical" style={{ width: "100%" }} size="large">
        {goals.map((goal) => (
          <div key={goal.name} style={{ padding: "12px 0", borderBottom: "1px solid #f0f0f0" }}>
            <Row justify="space-between" align="middle" style={{ marginBottom: 8 }}>
              <Col>
                <Space>
                  <Typography.Text strong style={{ fontSize: 15 }}>
                    {goal.name}
                  </Typography.Text>
                  <Tag color={priorityColors[goal.priority]}>{goal.priority}</Tag>
                  {goal.onTrack ? (
                    <Tag icon={<CheckCircleOutlined />} color="success">On Track</Tag>
                  ) : (
                    <Tag icon={<WarningOutlined />} color="warning">Needs Attention</Tag>
                  )}
                </Space>
              </Col>
              <Col>
                <Space>
                  <ClockCircleOutlined style={{ color: "#999" }} />
                  <Typography.Text type="secondary">
                    {goal.targetYear} ({Math.floor(goal.monthsRemaining / 12)}y {goal.monthsRemaining % 12}m left)
                  </Typography.Text>
                </Space>
              </Col>
            </Row>

            <Progress
              percent={Math.min(goal.progressPct, 100)}
              strokeColor={goal.onTrack ? "#52c41a" : "#faad14"}
              format={() => (hidden ? `${MASK}%` : `${goal.progressPct.toFixed(1)}%`)}
            />

            <Row gutter={16} style={{ marginTop: 8 }}>
              <Col xs={12} sm={6}>
                <Typography.Text type="secondary" style={{ fontSize: 12 }}>Target</Typography.Text>
                <br />
                <Typography.Text strong>
                  {hidden ? `\u20B9${MASK}` : formatCompact(goal.targetAmount)}
                </Typography.Text>
              </Col>
              <Col xs={12} sm={6}>
                <Typography.Text type="secondary" style={{ fontSize: 12 }}>Allocated</Typography.Text>
                <br />
                <Typography.Text strong>
                  {hidden ? `\u20B9${MASK}` : formatCompact(goal.currentAllocation)}
                </Typography.Text>
              </Col>
              <Col xs={12} sm={6}>
                <Typography.Text type="secondary" style={{ fontSize: 12 }}>Projected at {goal.targetYear}</Typography.Text>
                <br />
                <Typography.Text strong style={{ color: goal.onTrack ? "#52c41a" : "#faad14" }}>
                  {hidden ? `\u20B9${MASK}` : formatCompact(goal.projectedValue)}
                </Typography.Text>
              </Col>
              <Col xs={12} sm={6}>
                <Typography.Text type="secondary" style={{ fontSize: 12 }}>Required SIP</Typography.Text>
                <br />
                <Typography.Text strong>
                  {hidden
                    ? `\u20B9${MASK}`
                    : goal.requiredMonthlySip > 0
                      ? `${formatCompact(goal.requiredMonthlySip)}/mo`
                      : "On track"}
                </Typography.Text>
              </Col>
            </Row>
          </div>
        ))}
      </Space>
    </Card>
  );
}
