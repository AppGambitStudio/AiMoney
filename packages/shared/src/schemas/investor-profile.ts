import { z } from "zod";

const goalSchema = z.object({
  name: z.string(),
  targetAmount: z.number().positive(),
  targetYear: z.number().int().min(2025).max(2060),
  priority: z.enum(["critical", "important", "aspirational"]),
});

const brokerAccountSchema = z.object({
  enabled: z.boolean(),
  primaryFor: z.array(z.enum(["mutual_fund", "value_stock", "gold", "silver"])),
});

const rebalancingRulesSchema = z.object({
  strategy: z.literal("hybrid"),
  criticalDriftPct: z.number().min(1).max(50).default(10),
  rebalanceFrequency: z.enum(["monthly", "quarterly", "semi_annual"]),
  preferNewMoney: z.boolean().default(true),
});

export const investorProfileSchema = z.object({
  personal: z.object({
    name: z.string().min(1),
    age: z.number().int().min(18).max(100),
    email: z.string().email().optional(),
    dependents: z.number().int().min(0).default(0),
    emergencyFundMonths: z.number().min(0).default(6),
  }),
  income: z.object({
    monthlySalary: z.number().min(0),
    otherIncome: z.number().min(0).default(0),
    annualBonus: z.number().min(0).default(0),
  }),
  expenses: z.object({
    monthlyFixed: z.number().min(0),
    monthlyVariable: z.number().min(0),
  }),
  savings: z.object({
    monthlySurplus: z.number().min(0),
    existingCorpus: z.number().min(0),
  }),
  goals: z.array(goalSchema).min(1),
  riskAppetite: z.object({
    score: z.number().int().min(1).max(5),
    maxDrawdownTolerance: z.number().min(0).max(1),
    investmentHorizon: z.enum(["medium", "long"]),
  }),
  investmentPhilosophy: z.string().optional(),
  excludedSectors: z.array(z.string()).default([]),
  brokerAccounts: z.object({
    zerodha: brokerAccountSchema.optional(),
    groww: brokerAccountSchema.optional(),
  }),
  rebalancingRules: rebalancingRulesSchema,
});

export type InvestorProfile = z.infer<typeof investorProfileSchema>;
export type InvestorGoal = z.infer<typeof goalSchema>;
export type RebalancingRules = z.infer<typeof rebalancingRulesSchema>;
