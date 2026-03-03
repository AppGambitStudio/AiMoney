import { Typography, Button, Space } from "antd";
import { ThunderboltOutlined } from "@ant-design/icons";
import { NewsFeed } from "../components/dashboard/NewsFeed";
import { useNewsFeed, useNewsAnalyze } from "../api/news";

export function NewsInsights() {
  const { data: newsData, isLoading } = useNewsFeed(50);
  const analyzeMutation = useNewsAnalyze();

  return (
    <div>
      <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 16 }}>
        <div>
          <Typography.Title level={3} style={{ margin: 0 }}>
            News & Insights
          </Typography.Title>
          <Typography.Paragraph type="secondary" style={{ marginTop: 4 }}>
            Market news analyzed by AI for investment decision factors.
          </Typography.Paragraph>
        </div>
        <Space>
          <Button
            type="primary"
            icon={<ThunderboltOutlined />}
            onClick={() => analyzeMutation.mutate()}
            loading={analyzeMutation.isPending}
          >
            Fetch & Analyze News
          </Button>
        </Space>
      </div>

      <NewsFeed articles={newsData?.data ?? []} loading={isLoading} />
    </div>
  );
}
