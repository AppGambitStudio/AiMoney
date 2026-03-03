import { useState, useEffect, useCallback } from "react";
import {
  Card,
  Typography,
  Form,
  Input,
  InputNumber,
  Select,
  Button,
  Space,
  Divider,
  Slider,
  Alert,
  Row,
  Col,
  App,
  Descriptions,
  Tag,
  Spin,
} from "antd";
import { PlusOutlined, DeleteOutlined, EditOutlined } from "@ant-design/icons";
import { useCreateInvestor, useInvestor, useUpdateInvestor } from "../api/investor";
import { useInvestorId } from "../hooks/useInvestorId";
import type { InvestorProfile as InvestorProfileType } from "@aimoney/shared";

type GoalPriority = "critical" | "important" | "aspirational";
type InvestmentHorizon = "medium" | "long";
type RebalanceFrequency = "monthly" | "quarterly" | "semi_annual";

interface GoalFormValues {
  name: string;
  targetAmount: number;
  targetYear: number;
  priority: GoalPriority;
}

const DRAFT_KEY = "aimoney_profile_draft";
const GOALS_DRAFT_KEY = "aimoney_profile_goals_draft";

const defaultFormValues = {
  dependents: 0,
  emergencyFundMonths: 6,
  otherIncome: 0,
  annualBonus: 0,
  riskScore: 3,
  maxDrawdownTolerance: 20,
  investmentHorizon: "long" as const,
  rebalanceFrequency: "quarterly" as const,
  criticalDriftPct: 10,
};

const defaultGoal: GoalFormValues = {
  name: "",
  targetAmount: 0,
  targetYear: 2035,
  priority: "important",
};

function formatINR(amount: number): string {
  return new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 }).format(amount);
}

// --- View Mode: shows existing profile ---
function ProfileView({ profile, onEdit }: { profile: InvestorProfileType; onEdit: () => void }) {
  const p = profile;
  return (
    <div>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 16 }}>
        <Typography.Title level={3} style={{ margin: 0 }}>Investor Profile</Typography.Title>
        <Button icon={<EditOutlined />} type="primary" onClick={onEdit}>Edit Profile</Button>
      </div>

      <Card title="Personal Details" style={{ marginBottom: 16 }}>
        <Descriptions column={{ xs: 1, sm: 2, md: 3 }}>
          <Descriptions.Item label="Name">{p.personal.name}</Descriptions.Item>
          <Descriptions.Item label="Age">{p.personal.age}</Descriptions.Item>
          <Descriptions.Item label="Email">{p.personal.email ?? "—"}</Descriptions.Item>
          <Descriptions.Item label="Dependents">{p.personal.dependents}</Descriptions.Item>
          <Descriptions.Item label="Emergency Fund">{p.personal.emergencyFundMonths} months</Descriptions.Item>
        </Descriptions>
      </Card>

      <Card title="Income & Expenses" style={{ marginBottom: 16 }}>
        <Descriptions column={{ xs: 1, sm: 2, md: 3 }}>
          <Descriptions.Item label="Monthly Salary">{formatINR(p.income.monthlySalary)}</Descriptions.Item>
          <Descriptions.Item label="Other Income">{formatINR(p.income.otherIncome)}</Descriptions.Item>
          <Descriptions.Item label="Annual Bonus">{formatINR(p.income.annualBonus)}</Descriptions.Item>
          <Descriptions.Item label="Fixed Expenses">{formatINR(p.expenses.monthlyFixed)}</Descriptions.Item>
          <Descriptions.Item label="Variable Expenses">{formatINR(p.expenses.monthlyVariable)}</Descriptions.Item>
        </Descriptions>
      </Card>

      <Card title="Savings" style={{ marginBottom: 16 }}>
        <Descriptions column={{ xs: 1, sm: 2 }}>
          <Descriptions.Item label="Monthly Surplus">{formatINR(p.savings.monthlySurplus)}</Descriptions.Item>
          <Descriptions.Item label="Existing Corpus">{formatINR(p.savings.existingCorpus)}</Descriptions.Item>
        </Descriptions>
      </Card>

      <Card title="Investment Goals" style={{ marginBottom: 16 }}>
        {p.goals.map((goal, i) => (
          <Card.Grid key={i} style={{ width: "100%", padding: 16 }}>
            <Row justify="space-between" align="middle">
              <Col>
                <Typography.Text strong>{goal.name}</Typography.Text>
                <Tag color={goal.priority === "critical" ? "red" : goal.priority === "important" ? "orange" : "blue"} style={{ marginLeft: 8 }}>
                  {goal.priority}
                </Tag>
              </Col>
              <Col>
                <Typography.Text>{formatINR(goal.targetAmount)} by {goal.targetYear}</Typography.Text>
              </Col>
            </Row>
          </Card.Grid>
        ))}
      </Card>

      <Card title="Risk Appetite & Strategy" style={{ marginBottom: 16 }}>
        <Descriptions column={{ xs: 1, sm: 2, md: 3 }}>
          <Descriptions.Item label="Risk Score">{p.riskAppetite.score} / 5</Descriptions.Item>
          <Descriptions.Item label="Max Drawdown">{(p.riskAppetite.maxDrawdownTolerance * 100).toFixed(0)}%</Descriptions.Item>
          <Descriptions.Item label="Horizon">{p.riskAppetite.investmentHorizon === "long" ? "Long (7+ years)" : "Medium (3-7 years)"}</Descriptions.Item>
          <Descriptions.Item label="Rebalance">{p.rebalancingRules.rebalanceFrequency}</Descriptions.Item>
          <Descriptions.Item label="Critical Drift">{p.rebalancingRules.criticalDriftPct}%</Descriptions.Item>
          <Descriptions.Item label="Strategy">{p.rebalancingRules.strategy}</Descriptions.Item>
        </Descriptions>
        {p.investmentPhilosophy && (
          <div style={{ marginTop: 12 }}>
            <Typography.Text type="secondary">Philosophy: </Typography.Text>
            <Typography.Text>{p.investmentPhilosophy}</Typography.Text>
          </div>
        )}
      </Card>
    </div>
  );
}

// --- Edit/Create form ---
function ProfileForm({
  existingProfile,
  onSuccess,
  onCancel,
}: {
  existingProfile?: InvestorProfileType;
  onSuccess: (id: string) => void;
  onCancel?: () => void;
}) {
  const [form] = Form.useForm();
  const { message } = App.useApp();
  const { investorId } = useInvestorId();
  const createInvestor = useCreateInvestor();
  const updateInvestor = useUpdateInvestor(investorId);
  const isEditing = !!existingProfile;

  const [status, setStatus] = useState<{ type: "success" | "error" | "info"; text: string } | null>(null);
  const [goals, setGoals] = useState<GoalFormValues[]>(() => {
    if (existingProfile) {
      return existingProfile.goals.map((g) => ({
        name: g.name,
        targetAmount: g.targetAmount,
        targetYear: g.targetYear,
        priority: g.priority,
      }));
    }
    try {
      const raw = localStorage.getItem(GOALS_DRAFT_KEY);
      return raw ? JSON.parse(raw) : [{ ...defaultGoal }];
    } catch {
      return [{ ...defaultGoal }];
    }
  });

  useEffect(() => {
    if (existingProfile) {
      const p = existingProfile;
      form.setFieldsValue({
        name: p.personal.name,
        age: p.personal.age,
        email: p.personal.email,
        dependents: p.personal.dependents,
        emergencyFundMonths: p.personal.emergencyFundMonths,
        monthlySalary: p.income.monthlySalary,
        otherIncome: p.income.otherIncome,
        annualBonus: p.income.annualBonus,
        monthlyFixed: p.expenses.monthlyFixed,
        monthlyVariable: p.expenses.monthlyVariable,
        monthlySurplus: p.savings.monthlySurplus,
        existingCorpus: p.savings.existingCorpus,
        riskScore: p.riskAppetite.score,
        maxDrawdownTolerance: p.riskAppetite.maxDrawdownTolerance * 100,
        investmentHorizon: p.riskAppetite.investmentHorizon,
        rebalanceFrequency: p.rebalancingRules.rebalanceFrequency,
        criticalDriftPct: p.rebalancingRules.criticalDriftPct,
        investmentPhilosophy: p.investmentPhilosophy,
      });
    } else {
      try {
        const raw = localStorage.getItem(DRAFT_KEY);
        if (raw) {
          form.setFieldsValue(JSON.parse(raw));
          setStatus({ type: "info", text: "Restored your previous draft." });
        }
      } catch { /* ignore */ }
    }
  }, [form, existingProfile]);

  const saveDraft = useCallback(() => {
    if (isEditing) return;
    try {
      localStorage.setItem(DRAFT_KEY, JSON.stringify(form.getFieldsValue()));
      localStorage.setItem(GOALS_DRAFT_KEY, JSON.stringify(goals));
    } catch { /* ignore */ }
  }, [form, goals, isEditing]);

  const addGoal = () => {
    const updated = [...goals, { ...defaultGoal }];
    setGoals(updated);
  };

  const removeGoal = (index: number) => {
    if (goals.length > 1) setGoals(goals.filter((_, i) => i !== index));
  };

  const updateGoal = (index: number, field: keyof GoalFormValues, value: unknown) => {
    const updated = [...goals];
    updated[index] = { ...updated[index], [field]: value };
    setGoals(updated);
  };

  const buildProfile = (values: Record<string, unknown>): InvestorProfileType | null => {
    const v = values as {
      name: string; age: number; email?: string; dependents: number; emergencyFundMonths: number;
      monthlySalary: number; otherIncome: number; annualBonus: number;
      monthlyFixed: number; monthlyVariable: number;
      monthlySurplus: number; existingCorpus: number;
      riskScore: number; maxDrawdownTolerance: number;
      investmentHorizon: InvestmentHorizon; rebalanceFrequency: RebalanceFrequency;
      criticalDriftPct: number; investmentPhilosophy?: string;
    };

    const filteredGoals = goals.filter((g) => g.name.trim() !== "");
    if (filteredGoals.length === 0) {
      message.error("Please add at least one investment goal with a name.");
      setStatus({ type: "error", text: "At least one goal is required." });
      return null;
    }
    for (const g of filteredGoals) {
      if (g.targetAmount <= 0) {
        const msg = `Goal "${g.name}" needs a target amount > 0.`;
        message.error(msg);
        setStatus({ type: "error", text: msg });
        return null;
      }
    }

    return {
      personal: {
        name: v.name, age: v.age, email: v.email?.trim() || undefined,
        dependents: v.dependents ?? 0, emergencyFundMonths: v.emergencyFundMonths ?? 6,
      },
      income: { monthlySalary: v.monthlySalary, otherIncome: v.otherIncome ?? 0, annualBonus: v.annualBonus ?? 0 },
      expenses: { monthlyFixed: v.monthlyFixed, monthlyVariable: v.monthlyVariable },
      savings: { monthlySurplus: v.monthlySurplus, existingCorpus: v.existingCorpus },
      goals: filteredGoals,
      riskAppetite: {
        score: v.riskScore, maxDrawdownTolerance: v.maxDrawdownTolerance / 100,
        investmentHorizon: v.investmentHorizon,
      },
      investmentPhilosophy: v.investmentPhilosophy,
      excludedSectors: existingProfile?.excludedSectors ?? [],
      brokerAccounts: existingProfile?.brokerAccounts ?? {
        zerodha: { enabled: true, primaryFor: ["mutual_fund", "value_stock", "gold", "silver"] },
      },
      rebalancingRules: {
        strategy: "hybrid", criticalDriftPct: v.criticalDriftPct ?? 10,
        rebalanceFrequency: v.rebalanceFrequency, preferNewMoney: true,
      },
    };
  };

  const handleSubmit = async (values: Record<string, unknown>) => {
    setStatus(null);
    const profile = buildProfile(values);
    if (!profile) return;

    try {
      if (isEditing && investorId) {
        await updateInvestor.mutateAsync(profile);
        message.success("Profile updated!");
        setStatus({ type: "success", text: "Profile updated successfully." });
        onSuccess(investorId);
      } else {
        const result = await createInvestor.mutateAsync(profile);
        const newId = (result as { data?: { id?: string } })?.data?.id;
        if (newId) {
          message.success("Profile created!");
          localStorage.removeItem(DRAFT_KEY);
          localStorage.removeItem(GOALS_DRAFT_KEY);
          onSuccess(newId);
        }
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Failed to save profile";
      message.error(msg);
      setStatus({ type: "error", text: msg });
    }
  };

  const handleFinishFailed = ({ errorFields }: { errorFields: { name: (string | number)[]; errors: string[] }[] }) => {
    const fields = errorFields.map((f) => f.name.join(".")).join(", ");
    const msg = `Please fill required fields: ${fields}`;
    message.error(msg);
    setStatus({ type: "error", text: msg });
  };

  const isPending = createInvestor.isPending || updateInvestor.isPending;

  return (
    <div>
      <Typography.Title level={3}>{isEditing ? "Edit Profile" : "Create Investor Profile"}</Typography.Title>

      {status && (
        <Alert message={status.text} type={status.type} showIcon closable onClose={() => setStatus(null)} style={{ marginBottom: 16 }} />
      )}

      <Form
        form={form}
        layout="vertical"
        onFinish={handleSubmit}
        onFinishFailed={handleFinishFailed}
        onValuesChange={saveDraft}
        scrollToFirstError
        initialValues={isEditing ? undefined : defaultFormValues}
      >
        <Card title="Personal Details" style={{ marginBottom: 16 }}>
          <Row gutter={16}>
            <Col xs={24} sm={12}>
              <Form.Item name="name" label="Full Name" rules={[{ required: true, message: "Name is required" }]}>
                <Input placeholder="Enter your full name" />
              </Form.Item>
            </Col>
            <Col xs={24} sm={12}>
              <Form.Item name="email" label="Email">
                <Input type="email" placeholder="your@email.com" />
              </Form.Item>
            </Col>
            <Col xs={24} sm={8}>
              <Form.Item name="age" label="Age" rules={[{ required: true, message: "Age is required" }]}>
                <InputNumber min={18} max={100} style={{ width: "100%" }} />
              </Form.Item>
            </Col>
            <Col xs={24} sm={8}>
              <Form.Item name="dependents" label="Dependents">
                <InputNumber min={0} style={{ width: "100%" }} />
              </Form.Item>
            </Col>
            <Col xs={24} sm={8}>
              <Form.Item name="emergencyFundMonths" label="Emergency Fund (months)">
                <InputNumber min={0} style={{ width: "100%" }} />
              </Form.Item>
            </Col>
          </Row>
        </Card>

        <Card title="Income & Expenses" style={{ marginBottom: 16 }}>
          <Row gutter={16}>
            <Col xs={24} sm={8}>
              <Form.Item name="monthlySalary" label="Monthly Salary" rules={[{ required: true, message: "Required" }]}>
                <InputNumber min={0} style={{ width: "100%" }} prefix="INR" />
              </Form.Item>
            </Col>
            <Col xs={24} sm={8}>
              <Form.Item name="otherIncome" label="Other Monthly Income">
                <InputNumber min={0} style={{ width: "100%" }} prefix="INR" />
              </Form.Item>
            </Col>
            <Col xs={24} sm={8}>
              <Form.Item name="annualBonus" label="Annual Bonus">
                <InputNumber min={0} style={{ width: "100%" }} prefix="INR" />
              </Form.Item>
            </Col>
          </Row>
          <Divider />
          <Row gutter={16}>
            <Col xs={24} sm={8}>
              <Form.Item name="monthlyFixed" label="Fixed Monthly Expenses" rules={[{ required: true, message: "Required" }]}>
                <InputNumber min={0} style={{ width: "100%" }} prefix="INR" />
              </Form.Item>
            </Col>
            <Col xs={24} sm={8}>
              <Form.Item name="monthlyVariable" label="Variable Monthly Expenses" rules={[{ required: true, message: "Required" }]}>
                <InputNumber min={0} style={{ width: "100%" }} prefix="INR" />
              </Form.Item>
            </Col>
          </Row>
        </Card>

        <Card title="Savings" style={{ marginBottom: 16 }}>
          <Row gutter={16}>
            <Col xs={24} sm={12}>
              <Form.Item name="monthlySurplus" label="Monthly Investable Surplus" rules={[{ required: true, message: "Required" }]}>
                <InputNumber min={0} style={{ width: "100%" }} prefix="INR" />
              </Form.Item>
            </Col>
            <Col xs={24} sm={12}>
              <Form.Item name="existingCorpus" label="Existing Investment Corpus" rules={[{ required: true, message: "Required" }]}>
                <InputNumber min={0} style={{ width: "100%" }} prefix="INR" />
              </Form.Item>
            </Col>
          </Row>
        </Card>

        <Card title="Investment Goals" style={{ marginBottom: 16 }}>
          {goals.map((goal, index) => (
            <div key={index} style={{ marginBottom: 16, padding: 12, background: "#fafafa", borderRadius: 6 }}>
              <Row gutter={16} align="middle">
                <Col xs={24} sm={8}>
                  <Form.Item label="Goal Name" style={{ marginBottom: 0 }}>
                    <Input value={goal.name} onChange={(e) => updateGoal(index, "name", e.target.value)} placeholder="e.g., Retirement" />
                  </Form.Item>
                </Col>
                <Col xs={24} sm={6}>
                  <Form.Item label="Target Amount" style={{ marginBottom: 0 }}>
                    <InputNumber min={0} style={{ width: "100%" }} value={goal.targetAmount} onChange={(v) => updateGoal(index, "targetAmount", v ?? 0)} />
                  </Form.Item>
                </Col>
                <Col xs={24} sm={4}>
                  <Form.Item label="Target Year" style={{ marginBottom: 0 }}>
                    <InputNumber min={2025} max={2060} style={{ width: "100%" }} value={goal.targetYear} onChange={(v) => updateGoal(index, "targetYear", v ?? 2035)} />
                  </Form.Item>
                </Col>
                <Col xs={24} sm={4}>
                  <Form.Item label="Priority" style={{ marginBottom: 0 }}>
                    <Select value={goal.priority} onChange={(v) => updateGoal(index, "priority", v)} options={[
                      { value: "critical", label: "Critical" },
                      { value: "important", label: "Important" },
                      { value: "aspirational", label: "Aspirational" },
                    ]} />
                  </Form.Item>
                </Col>
                <Col xs={24} sm={2}>
                  <Button icon={<DeleteOutlined />} danger size="small" disabled={goals.length === 1} onClick={() => removeGoal(index)} style={{ marginTop: 24 }} />
                </Col>
              </Row>
            </div>
          ))}
          <Button type="dashed" icon={<PlusOutlined />} onClick={addGoal}>Add Goal</Button>
        </Card>

        <Card title="Risk Appetite & Strategy" style={{ marginBottom: 16 }}>
          <Row gutter={16}>
            <Col xs={24} sm={12}>
              <Form.Item name="riskScore" label="Risk Score (1 = Conservative, 5 = Aggressive)">
                <Slider min={1} max={5} marks={{ 1: "1", 2: "2", 3: "3", 4: "4", 5: "5" }} />
              </Form.Item>
            </Col>
            <Col xs={24} sm={12}>
              <Form.Item name="maxDrawdownTolerance" label="Max Drawdown Tolerance (%)">
                <Slider min={5} max={50} />
              </Form.Item>
            </Col>
            <Col xs={24} sm={8}>
              <Form.Item name="investmentHorizon" label="Investment Horizon">
                <Select options={[
                  { value: "medium", label: "Medium (3-7 years)" },
                  { value: "long", label: "Long (7+ years)" },
                ]} />
              </Form.Item>
            </Col>
            <Col xs={24} sm={8}>
              <Form.Item name="rebalanceFrequency" label="Rebalance Frequency">
                <Select options={[
                  { value: "monthly", label: "Monthly" },
                  { value: "quarterly", label: "Quarterly" },
                  { value: "semi_annual", label: "Semi-Annual" },
                ]} />
              </Form.Item>
            </Col>
            <Col xs={24} sm={8}>
              <Form.Item name="criticalDriftPct" label="Critical Drift Threshold (%)">
                <InputNumber min={1} max={50} style={{ width: "100%" }} />
              </Form.Item>
            </Col>
          </Row>
          <Form.Item name="investmentPhilosophy" label="Investment Philosophy (optional)">
            <Input.TextArea rows={3} placeholder="Describe your investment philosophy..." />
          </Form.Item>
        </Card>

        <Space>
          <Button type="primary" htmlType="submit" size="large" loading={isPending}>
            {isEditing ? "Save Changes" : "Create Profile"}
          </Button>
          {onCancel && (
            <Button size="large" onClick={onCancel}>Cancel</Button>
          )}
        </Space>
      </Form>
    </div>
  );
}

// --- Main page: decides between view/edit/create ---
export function InvestorProfile() {
  const { investorId, setInvestorId } = useInvestorId();
  const { data, isLoading } = useInvestor(investorId);
  const [editing, setEditing] = useState(false);

  if (isLoading) return <Spin size="large" style={{ display: "block", margin: "100px auto" }} />;

  const profile = data?.data?.profileConfig as InvestorProfileType | undefined;

  // No profile yet — show create form
  if (!investorId || !profile) {
    return (
      <ProfileForm
        onSuccess={(id) => {
          setInvestorId(id);
          setEditing(false);
        }}
      />
    );
  }

  // Editing existing profile
  if (editing) {
    return (
      <ProfileForm
        existingProfile={profile}
        onSuccess={() => setEditing(false)}
        onCancel={() => setEditing(false)}
      />
    );
  }

  // View mode
  return <ProfileView profile={profile} onEdit={() => setEditing(true)} />;
}
