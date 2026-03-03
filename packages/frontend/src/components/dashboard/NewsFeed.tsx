import { Card, List, Tag, Typography, Space } from "antd";
import type { NewsArticle } from "@aimoney/shared";

interface Props {
  articles: NewsArticle[];
  loading?: boolean;
}

const impactColors = {
  high: "red",
  medium: "orange",
  low: "default",
};

const sentimentColors = {
  positive: "green",
  negative: "red",
  neutral: "default",
};

export function NewsFeed({ articles, loading }: Props) {
  return (
    <Card title={"Market News & Decision Factors"} style={{ marginTop: 16 }}>
      <List
        loading={loading}
        dataSource={articles}
        renderItem={(article) => (
          <List.Item>
            <List.Item.Meta
              title={
                <Space>
                  {article.url ? (
                    <Typography.Link href={article.url} target="_blank" rel="noopener noreferrer" strong>
                      {article.title}
                    </Typography.Link>
                  ) : (
                    <Typography.Text strong>{article.title}</Typography.Text>
                  )}
                  {article.impactLevel && (
                    <Tag color={impactColors[article.impactLevel]}>{article.impactLevel}</Tag>
                  )}
                  {article.sentiment && (
                    <Tag color={sentimentColors[article.sentiment]}>{article.sentiment}</Tag>
                  )}
                </Space>
              }
              description={
                <div>
                  {article.summary && (
                    <Typography.Paragraph ellipsis={{ rows: 2 }} style={{ marginBottom: 4 }}>
                      {article.summary}
                    </Typography.Paragraph>
                  )}
                  <Space size="small">
                    <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                      {article.source}
                    </Typography.Text>
                    <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                      {new Date(article.publishedAt).toLocaleDateString("en-IN")}
                    </Typography.Text>
                    {article.affectedAssets?.slice(0, 3).map((asset) => (
                      <Tag key={asset} style={{ fontSize: 11 }}>
                        {asset}
                      </Tag>
                    ))}
                  </Space>
                </div>
              }
            />
          </List.Item>
        )}
        locale={{ emptyText: "No market news yet. Connect your brokers and analyze news." }}
      />
    </Card>
  );
}
