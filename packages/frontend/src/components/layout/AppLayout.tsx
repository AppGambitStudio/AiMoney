import { Layout, Typography } from "antd";
import { Sidebar } from "./Sidebar";

const { Header, Sider, Content } = Layout;

export function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <Layout style={{ minHeight: "100vh" }}>
      <Sider width={220} breakpoint="lg" collapsedWidth={60}>
        <div style={{ display: "flex", flexDirection: "column", height: "100%" }}>
          <div
            style={{
              height: 64,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              borderBottom: "1px solid rgba(255,255,255,0.1)",
            }}
          >
            <Typography.Title level={4} style={{ color: "#fff", margin: 0 }}>
              AI Money
            </Typography.Title>
          </div>
          <div style={{ flex: 1 }}>
            <Sidebar />
          </div>
          <div
            style={{
              padding: "12px 16px",
              borderTop: "1px solid rgba(255,255,255,0.1)",
              textAlign: "center",
            }}
          >
            <Typography.Text style={{ color: "rgba(255,255,255,0.45)", fontSize: 11 }}>
              v0.1.0
            </Typography.Text>
            <br />
            <a
              href="https://appgambit.com"
              target="_blank"
              rel="noopener noreferrer"
              style={{ color: "rgba(255,255,255,0.65)", fontSize: 11 }}
            >
              APPGAMBiT
            </a>
          </div>
        </div>
      </Sider>
      <Layout>
        <Header
          style={{
            background: "#fff",
            padding: "0 24px",
            display: "flex",
            alignItems: "center",
            borderBottom: "1px solid #f0f0f0",
          }}
        >
          <Typography.Text type="secondary">
            AI-Powered Investment Portfolio Manager by APPGAMBiT
          </Typography.Text>
        </Header>
        <Content style={{ margin: 24 }}>{children}</Content>
      </Layout>
    </Layout>
  );
}
