import { useState } from "react";
import {
  Card,
  Typography,
  Button,
  Space,
  Tag,
  Row,
  Col,
  Alert,
  Steps,
  Collapse,
  Divider,
  App,
} from "antd";
import {
  ApiOutlined,
  DisconnectOutlined,
  CheckCircleOutlined,
  InfoCircleOutlined,
  WarningOutlined,
  LinkOutlined,
  SafetyCertificateOutlined,
  LoadingOutlined,
} from "@ant-design/icons";
import { useBrokerStatus, useBrokerAuthUrl, useBrokerVerify, useBrokerDisconnect } from "../api/portfolio";

function BrokerCard({
  name,
  label,
  description,
  pricing,
  mcpUrl,
  connected,
  authenticated,
  isLoading,
}: {
  name: "zerodha" | "groww";
  label: string;
  description: string;
  pricing: React.ReactNode;
  mcpUrl: string;
  connected: boolean;
  authenticated: boolean;
  isLoading: boolean;
}) {
  const { message } = App.useApp();
  const authUrl = useBrokerAuthUrl(name);
  const verify = useBrokerVerify(name);
  const disconnect = useBrokerDisconnect(name);
  const [authOpened, setAuthOpened] = useState(false);
  const [warning, setWarning] = useState<string | null>(null);

  const statusTag = authenticated
    ? <Tag color="success">Authenticated</Tag>
    : connected
      ? <Tag color="processing">Awaiting Login</Tag>
      : <Tag color="default">Disconnected</Tag>;

  const handleConnect = async () => {
    try {
      const result = await authUrl.mutateAsync();
      const url = result?.data?.authUrl;
      const warn = result?.data?.warning;
      if (warn) setWarning(warn);
      if (url) {
        window.open(url, "_blank", "noopener,noreferrer");
        setAuthOpened(true);
        message.info(`Authorization page opened in a new tab. Complete the login there, then click 'Verify Connection'.`);
      } else {
        message.success(`${label} is already authenticated!`);
        setAuthOpened(false);
      }
    } catch (err) {
      message.error(`Failed to connect: ${err instanceof Error ? err.message : err}`);
    }
  };

  const handleVerify = async () => {
    try {
      const result = await verify.mutateAsync();
      if (result?.data?.authenticated) {
        message.success(`${label} connected and verified!`);
        setAuthOpened(false);
      } else {
        message.warning(result?.data?.message ?? "Not authenticated yet. Complete the login in the browser tab, then try again.");
      }
    } catch (err) {
      message.error(`Verification failed: ${err instanceof Error ? err.message : err}`);
    }
  };

  const handleDisconnect = () => {
    disconnect.mutate();
    setAuthOpened(false);
  };

  return (
    <Card
      title={
        <Space>
          <Typography.Text strong>{label}</Typography.Text>
          {statusTag}
        </Space>
      }
      loading={isLoading}
    >
      <Typography.Paragraph type="secondary">{description}</Typography.Paragraph>
      <Typography.Paragraph>
        {pricing}
        <Tag>MCP: {mcpUrl}</Tag>
      </Typography.Paragraph>

      <Space wrap>
        {authenticated ? (
          <Button
            icon={<DisconnectOutlined />}
            onClick={handleDisconnect}
            loading={disconnect.isPending}
            danger
          >
            Disconnect
          </Button>
        ) : (
          <>
            {!authOpened && !connected ? (
              <Button
                type="primary"
                icon={<ApiOutlined />}
                onClick={handleConnect}
                loading={authUrl.isPending}
              >
                Connect {label.split(" ")[0]}
              </Button>
            ) : (
              <>
                <Button
                  type="primary"
                  icon={<SafetyCertificateOutlined />}
                  onClick={handleVerify}
                  loading={verify.isPending}
                >
                  Verify Connection
                </Button>
                <Button
                  icon={<ApiOutlined />}
                  onClick={handleConnect}
                  loading={authUrl.isPending}
                >
                  Re-open Login
                </Button>
                <Button
                  icon={<DisconnectOutlined />}
                  onClick={handleDisconnect}
                  loading={disconnect.isPending}
                  danger
                  type="text"
                >
                  Cancel
                </Button>
              </>
            )}
          </>
        )}
      </Space>

      {warning && (authOpened || connected) && (
        <Alert
          message="Disclaimer"
          description={warning}
          type="warning"
          showIcon
          icon={<WarningOutlined />}
          style={{ marginTop: 12 }}
        />
      )}

      {(authOpened || (connected && !authenticated)) && (
        <Alert
          message="Waiting for authentication"
          description={
            name === "groww"
              ? "An authorization page was opened in a new tab. Authorize AIMoney on Groww, then you'll be redirected back automatically. Click 'Verify Connection' to check status."
              : "A login page was opened in a new browser tab. Complete the login there (including 2FA if required), then click 'Verify Connection' above."
          }
          type="info"
          showIcon
          icon={<LoadingOutlined />}
          style={{ marginTop: 12 }}
        />
      )}
    </Card>
  );
}

export function BrokerConnections() {
  const { data: statusData, isLoading } = useBrokerStatus();

  const zerodha = statusData?.data?.zerodha ?? { connected: false, authenticated: false };
  const groww = statusData?.data?.groww ?? { connected: false, authenticated: false };

  return (
    <div>
      <Typography.Title level={3}>Broker Connections</Typography.Title>
      <Typography.Paragraph type="secondary">
        Connect your brokerage accounts via MCP (Model Context Protocol) to sync portfolio
        holdings automatically. AIMoney acts as an MCP client connecting to broker-hosted servers.
      </Typography.Paragraph>

      <Alert
        message="Sessions expire daily around 6 AM IST"
        description="Both Zerodha and Groww MCP sessions reset each morning. You'll need to re-authenticate daily for live portfolio sync."
        type="warning"
        showIcon
        icon={<WarningOutlined />}
        style={{ marginBottom: 24 }}
      />

      {/* Connection Status Cards */}
      <Row gutter={16} style={{ marginBottom: 24 }}>
        <Col xs={24} md={12}>
          <BrokerCard
            name="zerodha"
            label="Zerodha (Kite)"
            description="Primary broker — Mutual Funds, Stocks, Gold & Silver"
            pricing={<Tag color="green">Free</Tag>}
            mcpUrl="mcp.kite.trade/mcp"
            connected={zerodha.connected}
            authenticated={zerodha.authenticated}
            isLoading={isLoading}
          />
        </Col>
        <Col xs={24} md={12}>
          <BrokerCard
            name="groww"
            label="Groww"
            description="Secondary broker — Stocks & F&O only (no Mutual Fund support yet)"
            pricing={<Tag color="orange">Paid: Rs.499/mo</Tag>}
            mcpUrl="mcp.groww.in/mcp"
            connected={groww.connected}
            authenticated={groww.authenticated}
            isLoading={isLoading}
          />
        </Col>
      </Row>

      <Divider />

      {/* Setup Guides */}
      <Typography.Title level={4}>Setup Guides</Typography.Title>

      <Collapse
        items={[
          {
            key: "zerodha",
            label: (
              <Space>
                <CheckCircleOutlined style={{ color: "#52c41a" }} />
                <Typography.Text strong>Zerodha Kite MCP — Setup Guide</Typography.Text>
                <Tag color="green">Free, No API Key Needed</Tag>
              </Space>
            ),
            children: (
              <div>
                <Alert
                  message="Zerodha's hosted MCP server is free and requires no API key or Kite Connect subscription."
                  type="success"
                  showIcon
                  style={{ marginBottom: 16 }}
                />

                <Typography.Title level={5}>How It Works</Typography.Title>
                <Typography.Paragraph>
                  Zerodha provides a hosted MCP server at <Typography.Text code>mcp.kite.trade/mcp</Typography.Text>.
                  AIMoney connects to it as an MCP client using StreamableHTTP transport. Authentication happens via
                  Zerodha's OAuth 2FA — your credentials are never stored by AIMoney. The server returns a temporary
                  session token valid until ~6 AM IST next day.
                </Typography.Paragraph>

                <Typography.Title level={5}>Prerequisites</Typography.Title>
                <ul>
                  <li>An active Zerodha trading account</li>
                  <li>A web browser for the OAuth login step</li>
                  <li>No Kite Connect API key required (hosted version is free)</li>
                </ul>

                <Typography.Title level={5}>Connection Steps</Typography.Title>
                <Steps
                  direction="vertical"
                  size="small"
                  current={zerodha.authenticated ? 3 : zerodha.connected ? 1 : 0}
                  items={[
                    {
                      title: "Click 'Connect Zerodha' above",
                      description: "AIMoney connects to the Kite MCP server and calls the login tool to generate an auth URL.",
                    },
                    {
                      title: "Authenticate in your browser",
                      description:
                        "A new tab opens to Zerodha's login page. Enter your Kite credentials and complete 2FA. Your credentials go directly to Zerodha — AIMoney never sees them.",
                    },
                    {
                      title: "Verify connection",
                      description:
                        "After logging in, come back and click 'Verify Connection'. AIMoney checks the MCP session is authenticated.",
                    },
                    {
                      title: "Ready to sync",
                      description:
                        "Go to the Dashboard and click 'Sync Portfolio' to pull your latest holdings.",
                    },
                  ]}
                />

                <Typography.Title level={5} style={{ marginTop: 16 }}>
                  Available Data
                </Typography.Title>
                <Row gutter={[8, 8]}>
                  {[
                    "Stock Holdings",
                    "Mutual Fund Holdings",
                    "Positions",
                    "Account Margins",
                    "Live Quotes & LTP",
                    "Historical Data",
                    "Instrument Search",
                    "GTT Orders",
                    "Order History",
                  ].map((item) => (
                    <Col key={item}>
                      <Tag color="blue">{item}</Tag>
                    </Col>
                  ))}
                </Row>

                <Alert
                  message="Limitations on Hosted Version"
                  description="Order placement and historical trade data are disabled on the hosted server for security. For full access, self-host using the open-source server (Go 1.21+ required)."
                  type="info"
                  showIcon
                  style={{ marginTop: 16 }}
                />

                <Divider />
                <Space>
                  <Button
                    type="link"
                    icon={<LinkOutlined />}
                    href="https://github.com/zerodha/kite-mcp-server"
                    target="_blank"
                  >
                    GitHub Repo
                  </Button>
                  <Button
                    type="link"
                    icon={<LinkOutlined />}
                    href="https://zerodha.com/z-connect/featured/connect-your-zerodha-account-to-ai-assistants-with-kite-mcp"
                    target="_blank"
                  >
                    Zerodha Blog Post
                  </Button>
                  <Button
                    type="link"
                    icon={<LinkOutlined />}
                    href="https://support.zerodha.com/category/trading-and-markets/general-kite/others-kite/articles/connect-zerodha-ai-assistant"
                    target="_blank"
                  >
                    Zerodha Support
                  </Button>
                </Space>
              </div>
            ),
          },
          {
            key: "groww",
            label: (
              <Space>
                <InfoCircleOutlined style={{ color: "#faad14" }} />
                <Typography.Text strong>Groww MCP — Setup Guide</Typography.Text>
                <Tag color="orange">Paid: Rs.499/mo + Taxes</Tag>
              </Space>
            ),
            children: (
              <div>
                <Alert
                  message="Groww MCP requires a paid Trading API subscription (Rs.499/month + taxes) and F&O trading enabled on your account."
                  type="warning"
                  showIcon
                  style={{ marginBottom: 16 }}
                />

                <Typography.Title level={5}>How It Works</Typography.Title>
                <Typography.Paragraph>
                  Groww provides a hosted MCP server at <Typography.Text code>mcp.groww.in/mcp</Typography.Text>.
                  Authentication uses OAuth 2.0 — click "Connect Groww" and authorize in your browser.
                  AIMoney never sees your Groww password. Tokens expire daily at 6:00 AM IST.
                </Typography.Paragraph>

                <Typography.Title level={5}>Prerequisites</Typography.Title>
                <ul>
                  <li>An active Groww account</li>
                  <li>F&O trading must be enabled on your account</li>
                  <li>
                    <Typography.Text strong>Trading API subscription</Typography.Text> — Rs.499/month + taxes
                    (activate from: Profile &rarr; Settings &rarr; Trading APIs)
                  </li>
                  <li>DDPI authorization (required for sell orders from demat account)</li>
                </ul>

                <Typography.Title level={5}>Connection Steps</Typography.Title>
                <Steps
                  direction="vertical"
                  size="small"
                  current={groww.authenticated ? 3 : groww.connected ? 1 : 0}
                  items={[
                    {
                      title: "Subscribe to Trading APIs",
                      description:
                        "Go to Groww app/web → Profile → Settings → Trading APIs → Subscribe (Rs.499/mo).",
                    },
                    {
                      title: "Click 'Connect Groww' above",
                      description:
                        "AIMoney starts the OAuth flow and opens Groww's authorization page in a new tab. Log in and authorize AIMoney.",
                    },
                    {
                      title: "Automatic redirect",
                      description:
                        "After authorizing, Groww redirects you back to AIMoney. The connection completes automatically. Click 'Verify Connection' to confirm.",
                    },
                    {
                      title: "Ready to sync",
                      description:
                        "Go to the Dashboard and click 'Sync Portfolio' to pull your Groww stock holdings.",
                    },
                  ]}
                />

                <Typography.Title level={5} style={{ marginTop: 16 }}>
                  Available Data
                </Typography.Title>
                <Row gutter={[8, 8]}>
                  {[
                    "Stock Holdings",
                    "Positions",
                    "Live Quotes & LTP",
                    "OHLC Data",
                    "Historical Candles",
                    "Instrument Search",
                    "Order Management",
                    "Margin Info",
                    "Technical Indicators",
                  ].map((item) => (
                    <Col key={item}>
                      <Tag color="purple">{item}</Tag>
                    </Col>
                  ))}
                </Row>

                <Alert
                  message="No Mutual Fund Support"
                  description="Groww MCP currently does NOT support Mutual Fund data. All MF holdings must come from Zerodha. Groww has indicated MF support is planned for a future release."
                  type="error"
                  showIcon
                  icon={<WarningOutlined />}
                  style={{ marginTop: 16 }}
                />

                <Divider />
                <Space>
                  <Button
                    type="link"
                    icon={<LinkOutlined />}
                    href="https://groww.in/updates/groww-mcp"
                    target="_blank"
                  >
                    Official Groww MCP Page
                  </Button>
                </Space>
              </div>
            ),
          },
        ]}
        style={{ marginBottom: 24 }}
      />

      <Divider />

      {/* Architecture note */}
      <Card size="small" style={{ background: "#fafafa" }}>
        <Typography.Title level={5}>How AIMoney Connects</Typography.Title>
        <Typography.Paragraph style={{ fontFamily: "monospace", fontSize: 13, marginBottom: 0 }}>
          AIMoney Backend (Hono) → MCP SDK Client → StreamableHTTP transport → mcp.kite.trade/mcp
          <br />
          {"                                                                    "}→ mcp.groww.in/mcp (OAuth 2.0)
        </Typography.Paragraph>
        <Typography.Paragraph type="secondary" style={{ marginTop: 8, marginBottom: 0 }}>
          The backend acts as an MCP client. Zerodha authenticates via its login tool. Groww uses
          standard OAuth 2.0 with PKCE — your credentials never touch AIMoney.
        </Typography.Paragraph>
      </Card>
    </div>
  );
}
