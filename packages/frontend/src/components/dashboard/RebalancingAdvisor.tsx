import { Card, Tag, Typography, Space, Row, Col, Button, Spin, Empty, Alert } from "antd";
import {
  SwapOutlined,
  ArrowUpOutlined,
  ArrowDownOutlined,
  PauseCircleOutlined,
  ThunderboltOutlined,
  ReloadOutlined,
  CheckCircleOutlined,
} from "@ant-design/icons";
import { usePrivacyMode } from "../../hooks/usePrivacyMode";
import { ASSET_CLASS_LABELS, type RebalanceAction, type RebalanceLlmAdvice } from "@aimoney/shared";

interface Props {
  actions: RebalanceAction[] | null;
  llmAdvice: RebalanceLlmAdvice | null;
  status: string;
  onGenerate: () => void;
  isTriggering: boolean;
}

function formatInr(value: number): string {
  if (value >= 10000000) return `\u20B9${(value / 10000000).toFixed(1)} Cr`;
  if (value >= 100000) return `\u20B9${(value / 100000).toFixed(1)} L`;
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(value);
}

const actionIcons: Record<string, React.ReactNode> = {
  increase_sip: <ArrowUpOutlined style={{ color: "#52c41a" }} />,
  decrease_sip: <ArrowDownOutlined style={{ color: "#faad14" }} />,
  lumpsum_buy: <ArrowUpOutlined style={{ color: "#1890ff" }} />,
  partial_sell: <ArrowDownOutlined style={{ color: "#ff4d4f" }} />,
  hold: <PauseCircleOutlined style={{ color: "#8c8c8c" }} />,
};

const actionLabels: Record<string, string> = {
  increase_sip: "Increase SIP",
  decrease_sip: "Decrease SIP",
  lumpsum_buy: "Lump-sum Buy",
  partial_sell: "Partial Sell",
  hold: "Hold",
};

const urgencyColors: Record<string, string> = {
  immediate: "red",
  next_month: "orange",
  monitor: "default",
};

export function RebalancingAdvisor({ actions, llmAdvice, status, onGenerate, isTriggering }: Props) {
  const { hidden } = usePrivacyMode();
  const isGenerating = status === "generating" || isTriggering;
  const MASK = "****";

  return (
    <Card
      title={
        <Space>
          <SwapOutlined />
          <span>Rebalancing Advisor</span>
          {status === "ready" && llmAdvice && (
            <Tag icon={<ThunderboltOutlined />} color="purple">AI Enhanced</Tag>
          )}
        </Space>
      }
      extra={
        <Button
          type={actions ? "default" : "primary"}
          icon={<ReloadOutlined spin={isGenerating} />}
          onClick={onGenerate}
          disabled={isGenerating}
          size="small"
        >
          {isGenerating ? "Analyzing..." : actions ? "Refresh" : "Generate Advice"}
        </Button>
      }
    >
      {/* AI Summary */}
      {llmAdvice?.summary && (
        <Alert
          message={
            <Space>
              <ThunderboltOutlined style={{ color: "#722ed1" }} />
              <Typography.Text strong>AI Analysis</Typography.Text>
            </Space>
          }
          description={llmAdvice.summary}
          type="info"
          style={{ marginBottom: 16 }}
        />
      )}

      {/* Market Context */}
      {llmAdvice?.marketContext && (
        <Typography.Paragraph type="secondary" style={{ fontSize: 13, marginBottom: 16 }}>
          {llmAdvice.marketContext}
        </Typography.Paragraph>
      )}

      {/* Loading state */}
      {isGenerating && !actions && (
        <div style={{ textAlign: "center", padding: 32 }}>
          <Spin size="large" />
          <Typography.Paragraph type="secondary" style={{ marginTop: 16 }}>
            Computing rebalance actions and AI recommendations...
          </Typography.Paragraph>
        </div>
      )}

      {/* Rule-based actions (shown immediately, enriched by LLM when ready) */}
      {actions && (actions as RebalanceAction[]).length > 0 && (
        <Space direction="vertical" style={{ width: "100%" }} size="middle">
          {(actions as RebalanceAction[]).map((action) => {
            const enhanced = llmAdvice?.actionPlan?.find(
              (a) => a.assetClass.toLowerCase().replace(/\s+/g, "_") === action.assetClass,
            );

            return (
              <div
                key={action.assetClass}
                style={{
                  padding: 12,
                  borderRadius: 8,
                  border: "1px solid #f0f0f0",
                  background: "#fafafa",
                }}
              >
                <Row justify="space-between" align="middle">
                  <Col>
                    <Space>
                      {actionIcons[action.action] ?? null}
                      <Typography.Text strong>
                        {ASSET_CLASS_LABELS[action.assetClass as keyof typeof ASSET_CLASS_LABELS] ?? action.assetClass}
                      </Typography.Text>
                      <Tag>{actionLabels[action.action] ?? action.action}</Tag>
                      {enhanced?.urgency && (
                        <Tag color={urgencyColors[enhanced.urgency] ?? "default"}>{enhanced.urgency}</Tag>
                      )}
                    </Space>
                  </Col>
                  {action.suggestedAmount != null && action.suggestedAmount > 0 && (
                    <Col>
                      <Typography.Text strong style={{ fontSize: 16 }}>
                        {hidden ? `\u20B9${MASK}` : formatInr(action.suggestedAmount)}
                      </Typography.Text>
                    </Col>
                  )}
                </Row>

                <Typography.Paragraph
                  type="secondary"
                  style={{ margin: "8px 0 0", fontSize: 13 }}
                >
                  {enhanced?.reasoning ?? action.reason}
                </Typography.Paragraph>

                {enhanced?.taxImplication && (
                  <Typography.Text type="warning" style={{ fontSize: 12 }}>
                    Tax note: {enhanced.taxImplication}
                  </Typography.Text>
                )}
              </div>
            );
          })}
        </Space>
      )}

      {/* Loading LLM while actions are already shown */}
      {isGenerating && actions && (actions as RebalanceAction[]).length > 0 && !llmAdvice && (
        <div style={{ marginTop: 12, textAlign: "center" }}>
          <Spin size="small" />
          <Typography.Text type="secondary" style={{ marginLeft: 8, fontSize: 12 }}>
            Enhancing with AI analysis...
          </Typography.Text>
        </div>
      )}

      {/* No actions needed */}
      {!isGenerating && actions && (actions as RebalanceAction[]).length === 0 && (
        <Empty description="No rebalancing needed. Your portfolio is well-aligned with targets." />
      )}

      {/* Initial state */}
      {status === "none" && !isGenerating && (
        <Empty description="Click 'Generate Advice' to get AI-powered rebalancing recommendations based on your portfolio drift and monthly surplus." />
      )}

      {/* Failed state */}
      {status === "failed" && (
        <Alert
          message="Analysis failed"
          description="Click 'Refresh' to try again."
          type="error"
          style={{ marginTop: 8 }}
        />
      )}

      {/* Next review */}
      {llmAdvice?.nextReviewDate && (
        <div style={{ marginTop: 16, textAlign: "right" }}>
          <Typography.Text type="secondary" style={{ fontSize: 12 }}>
            <CheckCircleOutlined /> Suggested next review: {llmAdvice.nextReviewDate}
          </Typography.Text>
        </div>
      )}
    </Card>
  );
}
