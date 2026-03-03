import { Card, Col, Row, Statistic, Tooltip, Typography } from "antd";
import { ArrowUpOutlined, ArrowDownOutlined, InfoCircleOutlined } from "@ant-design/icons";
import { usePrivacyMode } from "../../hooks/usePrivacyMode";

interface Props {
  totalValue: number;
  totalInvested: number;
  totalPnl: number;
  totalPnlPct: number;
  dayChange?: number;
  dayChangePct?: number;
  availableCash?: number;
  xirr?: number;
}

function formatInr(value: number): string {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(value);
}

const MASK = "****";

export function PortfolioSummary({
  totalValue,
  totalInvested,
  totalPnl,
  totalPnlPct,
  dayChange,
  dayChangePct,
  availableCash,
  xirr,
}: Props) {
  const { hidden } = usePrivacyMode();
  const pnlPositive = totalPnl >= 0;
  const dayPositive = (dayChange ?? 0) >= 0;

  const maskedInr = (v: number) => (hidden ? `₹${MASK}` : formatInr(v));
  const maskedPct = (v: number) => (hidden ? `${MASK}%` : `${v.toFixed(2)}%`);

  return (
    <Row gutter={[16, 16]}>
      <Col xs={24} sm={12} lg={6}>
        <Card>
          <Statistic title="Portfolio Value" value={totalValue} formatter={() => maskedInr(totalValue)} />
        </Card>
      </Col>
      <Col xs={24} sm={12} lg={6}>
        <Card>
          <Statistic title="Total Invested" value={totalInvested} formatter={() => maskedInr(totalInvested)} />
        </Card>
      </Col>
      <Col xs={24} sm={12} lg={6}>
        <Card>
          <Statistic
            title="Total P&L"
            value={totalPnl}
            formatter={() => maskedInr(totalPnl)}
            valueStyle={{ color: hidden ? undefined : pnlPositive ? "#3f8600" : "#cf1322" }}
            prefix={hidden ? null : pnlPositive ? <ArrowUpOutlined /> : <ArrowDownOutlined />}
            suffix={
              <Typography.Text type="secondary" style={{ fontSize: 14 }}>
                ({maskedPct(totalPnlPct)})
              </Typography.Text>
            }
          />
        </Card>
      </Col>
      <Col xs={24} sm={12} lg={6}>
        <Card>
          <Statistic
            title="Day Change"
            value={dayChange ?? 0}
            formatter={() => maskedInr(dayChange ?? 0)}
            valueStyle={{ color: hidden ? undefined : dayPositive ? "#3f8600" : "#cf1322" }}
            prefix={hidden ? null : dayPositive ? <ArrowUpOutlined /> : <ArrowDownOutlined />}
            suffix={
              dayChangePct != null ? (
                <Typography.Text type="secondary" style={{ fontSize: 14 }}>
                  ({maskedPct(dayChangePct)})
                </Typography.Text>
              ) : null
            }
          />
        </Card>
      </Col>
      {availableCash != null && (
        <Col xs={24} sm={12} lg={6}>
          <Card>
            <Statistic
              title="Available Cash"
              value={availableCash}
              formatter={() => maskedInr(availableCash)}
            />
          </Card>
        </Col>
      )}
      {xirr != null && (
        <Col xs={24} sm={12} lg={6}>
          <Card>
            <Statistic
              title={
                <Tooltip title="Approximate portfolio-level XIRR based on investment history">
                  <span>XIRR <InfoCircleOutlined style={{ fontSize: 12, color: "#999" }} /></span>
                </Tooltip>
              }
              value={xirr * 100}
              formatter={() => (hidden ? `${MASK}%` : `${(xirr * 100).toFixed(2)}%`)}
              valueStyle={{ color: hidden ? undefined : xirr >= 0 ? "#3f8600" : "#cf1322" }}
              prefix={hidden ? null : xirr >= 0 ? <ArrowUpOutlined /> : <ArrowDownOutlined />}
            />
          </Card>
        </Col>
      )}
    </Row>
  );
}
