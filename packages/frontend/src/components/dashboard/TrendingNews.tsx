import { Card, Typography, Tag, Space, Row, Col, Divider, Empty, Badge, Button, Spin, Tooltip } from "antd";
import {
  FireOutlined,
  CheckCircleOutlined,
  CloseCircleOutlined,
  ClockCircleOutlined,
  RiseOutlined,
  FallOutlined,
  ThunderboltOutlined,
  ReloadOutlined,
  InfoCircleOutlined,
} from "@ant-design/icons";
import type { NewsArticle, PersonalizedInsight } from "@aimoney/shared";
import { usePersonalizedInsights, useGenerateInsights } from "../../api/news";
import { useInvestorId } from "../../hooks/useInvestorId";
import { useState } from "react";

interface Props {
  articles: NewsArticle[];
  loading?: boolean;
}

function timeAgo(dateStr: string): string {
  const diff = Date.now() - new Date(dateStr).getTime();
  const hours = Math.floor(diff / (1000 * 60 * 60));
  if (hours < 1) return "Just now";
  if (hours === 1) return "1 hour ago";
  if (hours < 24) return `${hours} hours ago`;
  return `${Math.floor(hours / 24)}d ago`;
}

function extractDosAndDonts(articles: NewsArticle[]): { dos: string[]; donts: string[] } {
  const dos: string[] = [];
  const donts: string[] = [];

  for (const article of articles) {
    if (article.decisionFactors && article.decisionFactors.length > 0) {
      for (const factor of article.decisionFactors) {
        if (factor.actionHint) {
          if (factor.impact === "positive") {
            dos.push(factor.actionHint);
          } else if (factor.impact === "negative") {
            donts.push(factor.actionHint);
          }
        }
      }
    }

    // Fallback: derive from sentiment + summary when no decision factors
    if (!article.decisionFactors?.length && article.sentiment && article.summary) {
      const snippet = article.title.length > 60 ? article.title.slice(0, 57) + "..." : article.title;
      if (article.sentiment === "positive" && article.impactLevel !== "low") {
        dos.push(`Watch: ${snippet}`);
      } else if (article.sentiment === "negative" && article.impactLevel !== "low") {
        donts.push(`Caution: ${snippet}`);
      }
    }
  }

  // Deduplicate and limit
  return {
    dos: [...new Set(dos)].slice(0, 5),
    donts: [...new Set(donts)].slice(0, 5),
  };
}

function PersonalizedInsightsCards({ insights, onRerun, isLoading }: {
  insights: PersonalizedInsight | null;
  onRerun: () => void;
  isLoading: boolean;
}) {
  const dos = insights?.dos ?? [];
  const donts = insights?.donts ?? [];

  return (
    <div style={{ marginBottom: 16 }}>
      {insights?.summary && (
        <Card size="small" style={{ marginBottom: 12, background: "#f6f8fa" }}>
          <Space>
            <ThunderboltOutlined style={{ color: "#722ed1" }} />
            <Typography.Text strong style={{ color: "#722ed1" }}>AI Market Outlook</Typography.Text>
            <Tooltip title="Personalized based on your profile, holdings, and recent news">
              <InfoCircleOutlined style={{ color: "#999", fontSize: 12 }} />
            </Tooltip>
          </Space>
          <Typography.Paragraph style={{ margin: "8px 0 0", fontSize: 13 }}>
            {insights.summary}
          </Typography.Paragraph>
          {insights.generatedAt && (
            <Typography.Text type="secondary" style={{ fontSize: 11 }}>
              Generated {timeAgo(insights.generatedAt)}
            </Typography.Text>
          )}
        </Card>
      )}

      <Row gutter={16}>
        <Col xs={24} md={12}>
          <Card
            size="small"
            title={
              <Space>
                <CheckCircleOutlined style={{ color: "#52c41a" }} />
                <Typography.Text strong style={{ color: "#52c41a" }}>
                  DO — Personalized Actions
                </Typography.Text>
              </Space>
            }
            extra={
              <Tooltip title="Re-run analysis with latest data">
                <Button
                  type="text"
                  size="small"
                  icon={<ReloadOutlined spin={isLoading} />}
                  onClick={onRerun}
                  loading={isLoading}
                />
              </Tooltip>
            }
            style={{ borderTop: "3px solid #52c41a", minHeight: 180 }}
          >
            {isLoading ? (
              <div style={{ textAlign: "center", padding: 24 }}>
                <Spin tip="Analyzing your portfolio context..." />
              </div>
            ) : dos.length > 0 ? (
              <ul style={{ paddingLeft: 16, margin: 0 }}>
                {dos.map((item, i) => (
                  <li key={i} style={{ marginBottom: 8 }}>
                    <Typography.Text strong style={{ fontSize: 13 }}>{item.action}</Typography.Text>
                    {item.reasoning && (
                      <Typography.Paragraph type="secondary" style={{ fontSize: 12, margin: "2px 0 0" }}>
                        {item.reasoning}
                      </Typography.Paragraph>
                    )}
                    {item.relatedNews && (
                      <Tag color="blue" style={{ fontSize: 10, marginTop: 2 }}>{item.relatedNews}</Tag>
                    )}
                  </li>
                ))}
              </ul>
            ) : (
              <Typography.Text type="secondary">
                {insights ? "No specific positive actions for your portfolio right now. Hold steady." : "Click the refresh button to generate personalized insights."}
              </Typography.Text>
            )}
          </Card>
        </Col>
        <Col xs={24} md={12}>
          <Card
            size="small"
            title={
              <Space>
                <CloseCircleOutlined style={{ color: "#ff4d4f" }} />
                <Typography.Text strong style={{ color: "#ff4d4f" }}>
                  DON'T — Personalized Cautions
                </Typography.Text>
              </Space>
            }
            style={{ borderTop: "3px solid #ff4d4f", minHeight: 180 }}
          >
            {isLoading ? (
              <div style={{ textAlign: "center", padding: 24 }}>
                <Spin />
              </div>
            ) : donts.length > 0 ? (
              <ul style={{ paddingLeft: 16, margin: 0 }}>
                {donts.map((item, i) => (
                  <li key={i} style={{ marginBottom: 8 }}>
                    <Typography.Text strong style={{ fontSize: 13 }}>{item.action}</Typography.Text>
                    {item.reasoning && (
                      <Typography.Paragraph type="secondary" style={{ fontSize: 12, margin: "2px 0 0" }}>
                        {item.reasoning}
                      </Typography.Paragraph>
                    )}
                    {item.relatedNews && (
                      <Tag color="red" style={{ fontSize: 10, marginTop: 2 }}>{item.relatedNews}</Tag>
                    )}
                  </li>
                ))}
              </ul>
            ) : (
              <Typography.Text type="secondary">
                {insights ? "No specific risk warnings for your portfolio. Continue with your plan." : "Click refresh on the DO card to generate insights."}
              </Typography.Text>
            )}
          </Card>
        </Col>
      </Row>
    </div>
  );
}

function GenericInsightsCards({ articles }: { articles: NewsArticle[] }) {
  const { dos, donts } = extractDosAndDonts(articles);

  if (dos.length === 0 && donts.length === 0) return null;

  return (
    <Row gutter={16} style={{ marginBottom: 16 }}>
      <Col xs={24} md={12}>
        <Card
          size="small"
          title={
            <Space>
              <CheckCircleOutlined style={{ color: "#52c41a" }} />
              <Typography.Text strong style={{ color: "#52c41a" }}>
                DO — Consider These Actions
              </Typography.Text>
            </Space>
          }
          style={{ borderTop: "3px solid #52c41a", minHeight: 180 }}
        >
          {dos.length > 0 ? (
            <ul style={{ paddingLeft: 20, margin: 0 }}>
              {dos.map((item, i) => (
                <li key={i} style={{ marginBottom: 6 }}>
                  <Typography.Text>{item}</Typography.Text>
                </li>
              ))}
            </ul>
          ) : (
            <Typography.Text type="secondary">
              No specific positive actions identified from recent news. Hold steady.
            </Typography.Text>
          )}
        </Card>
      </Col>
      <Col xs={24} md={12}>
        <Card
          size="small"
          title={
            <Space>
              <CloseCircleOutlined style={{ color: "#ff4d4f" }} />
              <Typography.Text strong style={{ color: "#ff4d4f" }}>
                DON'T — Exercise Caution
              </Typography.Text>
            </Space>
          }
          style={{ borderTop: "3px solid #ff4d4f", minHeight: 180 }}
        >
          {donts.length > 0 ? (
            <ul style={{ paddingLeft: 20, margin: 0 }}>
              {donts.map((item, i) => (
                <li key={i} style={{ marginBottom: 6 }}>
                  <Typography.Text>{item}</Typography.Text>
                </li>
              ))}
            </ul>
          ) : (
            <Typography.Text type="secondary">
              No specific risk warnings from recent news. Continue with your plan.
            </Typography.Text>
          )}
        </Card>
      </Col>
    </Row>
  );
}

export function TrendingNews({ articles, loading }: Props) {
  const { investorId } = useInvestorId();
  const insightsQuery = usePersonalizedInsights(investorId);
  const generateMutation = useGenerateInsights(investorId);
  const [insights, setInsights] = useState<PersonalizedInsight | null>(null);

  // Show insights from polling query when ready
  const polledInsights = insightsQuery.data?.data?.insights;
  const displayInsights = insights ?? polledInsights ?? null;

  // No auto-trigger — insights are generated only on user request (Re-run button)
  const handleRerun = () => {
    setInsights(null);
    generateMutation.mutate(undefined);
  };

  // Filter to last 24 hours
  const cutoff = Date.now() - 24 * 60 * 60 * 1000;
  const recent = articles.filter((a) => new Date(a.publishedAt).getTime() > cutoff);

  // Sort by impact: high > medium > low, then by recency
  const impactOrder = { high: 0, medium: 1, low: 2 };
  const sorted = [...recent].sort((a, b) => {
    const aImpact = impactOrder[a.impactLevel ?? "low"];
    const bImpact = impactOrder[b.impactLevel ?? "low"];
    if (aImpact !== bImpact) return aImpact - bImpact;
    return new Date(b.publishedAt).getTime() - new Date(a.publishedAt).getTime();
  });

  const top = sorted.slice(0, 8);

  if (!loading && top.length === 0) {
    return (
      <Card
        title={
          <Space>
            <FireOutlined style={{ color: "#fa541c" }} />
            <span>Trending News (Last 24h)</span>
          </Space>
        }
        style={{ marginTop: 16 }}
      >
        <Empty description="No recent news. Click 'Fetch & Analyze' on the News page to pull latest articles." />
      </Card>
    );
  }

  return (
    <div style={{ marginTop: 16 }}>
      {/* Personalized insights if investor is set up, otherwise generic */}
      {investorId ? (
        <PersonalizedInsightsCards
          insights={displayInsights}
          onRerun={handleRerun}
          isLoading={generateMutation.isPending}
        />
      ) : (
        <GenericInsightsCards articles={recent} />
      )}

      {/* Trending articles */}
      <Card
        title={
          <Space>
            <FireOutlined style={{ color: "#fa541c" }} />
            <span>Trending News (Last 24h)</span>
            <Badge count={top.length} style={{ backgroundColor: "#fa541c" }} />
          </Space>
        }
        loading={loading}
      >
        {top.map((article, i) => (
          <div key={article.id}>
            {i > 0 && <Divider style={{ margin: "10px 0" }} />}
            <Row gutter={12} align="top">
              <Col flex="auto">
                <Space size={4} wrap>
                  {article.impactLevel === "high" && (
                    <Tag color="red" style={{ marginRight: 0 }}>HIGH</Tag>
                  )}
                  {article.impactLevel === "medium" && (
                    <Tag color="orange" style={{ marginRight: 0 }}>MED</Tag>
                  )}
                  {article.sentiment === "positive" && (
                    <RiseOutlined style={{ color: "#52c41a", fontSize: 14 }} />
                  )}
                  {article.sentiment === "negative" && (
                    <FallOutlined style={{ color: "#ff4d4f", fontSize: 14 }} />
                  )}
                  <Typography.Text strong style={{ fontSize: 13 }}>
                    {article.url ? (
                      <a href={article.url} target="_blank" rel="noopener noreferrer">
                        {article.title}
                      </a>
                    ) : (
                      article.title
                    )}
                  </Typography.Text>
                </Space>

                {article.summary && (
                  <Typography.Paragraph
                    type="secondary"
                    ellipsis={{ rows: 2 }}
                    style={{ fontSize: 12, margin: "4px 0 4px 0" }}
                  >
                    {article.summary}
                  </Typography.Paragraph>
                )}

                <Space size={4}>
                  <Tag style={{ fontSize: 11 }}>{article.source}</Tag>
                  <Typography.Text type="secondary" style={{ fontSize: 11 }}>
                    <ClockCircleOutlined /> {timeAgo(article.publishedAt)}
                  </Typography.Text>
                  {article.affectedAssets?.slice(0, 3).map((asset) => (
                    <Tag key={asset} color="geekblue" style={{ fontSize: 10 }}>
                      {asset}
                    </Tag>
                  ))}
                </Space>
              </Col>
            </Row>
          </div>
        ))}
      </Card>
    </div>
  );
}
