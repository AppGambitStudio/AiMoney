import { z } from "zod";

export const targetAllocationSchema = z
  .object({
    mutual_fund: z.number().min(0).max(100),
    value_stock: z.number().min(0).max(100),
    gold: z.number().min(0).max(100),
    silver: z.number().min(0).max(100),
  })
  .refine((data) => data.mutual_fund + data.value_stock + data.gold + data.silver === 100, {
    message: "Target allocation must sum to 100%",
  });

export type TargetAllocation = z.infer<typeof targetAllocationSchema>;

export const targetAllocationDetailSchema = z.object({
  assetClass: z.enum(["mutual_fund", "value_stock", "gold", "silver"]),
  subCategory: z.string().optional(),
  targetPct: z.number().min(0).max(100),
  criticalDriftPct: z.number().min(1).max(50).default(10),
});

export type TargetAllocationDetail = z.infer<typeof targetAllocationDetailSchema>;
