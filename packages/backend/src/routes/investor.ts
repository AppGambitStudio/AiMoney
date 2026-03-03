import { Hono } from "hono";
import { zValidator } from "@hono/zod-validator";
import { z } from "zod";
import { eq } from "drizzle-orm";
import { db } from "../config/database.js";
import { investors, targetAllocations } from "../db/schema/index.js";
import {
  investorProfileSchema,
  targetAllocationSchema,
  successResponse,
  errorResponse,
} from "@aimoney/shared";

export const investorRoutes = new Hono();

// Create investor profile
investorRoutes.post(
  "/",
  zValidator("json", investorProfileSchema),
  async (c) => {
    const profile = c.req.valid("json");

    // Check for existing investor with same email
    if (profile.personal.email) {
      const existing = await db.query.investors.findFirst({
        where: eq(investors.email, profile.personal.email),
      });
      if (existing) {
        return c.json(
          errorResponse("DUPLICATE_EMAIL", `An investor profile with email ${profile.personal.email} already exists.`),
          409,
        );
      }
    }

    const [investor] = await db
      .insert(investors)
      .values({
        name: profile.personal.name,
        email: profile.personal.email,
        profileConfig: profile,
      })
      .returning();

    // Create default target allocation rows
    const defaultAllocations = [
      { assetClass: "mutual_fund", targetPct: 55 },
      { assetClass: "value_stock", targetPct: 30 },
      { assetClass: "gold", targetPct: 10 },
      { assetClass: "silver", targetPct: 5 },
    ];

    await db.insert(targetAllocations).values(
      defaultAllocations.map((a) => ({
        investorId: investor.id,
        assetClass: a.assetClass,
        targetPct: a.targetPct,
        criticalDriftPct: profile.rebalancingRules.criticalDriftPct,
      })),
    );

    return c.json(successResponse(investor), 201);
  },
);

// Get current investor (personal tool — returns the single profile)
investorRoutes.get("/me", async (c) => {
  const investor = await db.query.investors.findFirst();

  if (!investor) {
    return c.json(errorResponse("NOT_FOUND", "No investor profile found. Create one first."), 404);
  }

  return c.json(successResponse(investor));
});

// Get investor profile by ID
investorRoutes.get("/:id", async (c) => {
  const id = c.req.param("id");
  const investor = await db.query.investors.findFirst({
    where: eq(investors.id, id),
  });

  if (!investor) {
    return c.json(errorResponse("NOT_FOUND", "Investor not found"), 404);
  }

  return c.json(successResponse(investor));
});

// Update investor profile
investorRoutes.put(
  "/:id",
  zValidator("json", investorProfileSchema.partial()),
  async (c) => {
    const id = c.req.param("id");
    const updates = c.req.valid("json");

    const [updated] = await db
      .update(investors)
      .set({
        profileConfig: updates,
        updatedAt: new Date(),
      })
      .where(eq(investors.id, id))
      .returning();

    if (!updated) {
      return c.json(errorResponse("NOT_FOUND", "Investor not found"), 404);
    }

    return c.json(successResponse(updated));
  },
);

// Get target allocation
investorRoutes.get("/:id/allocation", async (c) => {
  const id = c.req.param("id");
  const allocations = await db.query.targetAllocations.findMany({
    where: eq(targetAllocations.investorId, id),
  });

  return c.json(successResponse(allocations));
});

// Update target allocation
investorRoutes.put(
  "/:id/allocation",
  zValidator("json", z.array(z.object({
    assetClass: z.enum(["mutual_fund", "value_stock", "gold", "silver"]),
    targetPct: z.number().min(0).max(100),
    criticalDriftPct: z.number().min(1).max(50).default(10),
  }))),
  async (c) => {
    const id = c.req.param("id");
    const allocations = c.req.valid("json");

    // Delete existing and re-insert
    await db.delete(targetAllocations).where(eq(targetAllocations.investorId, id));
    const inserted = await db
      .insert(targetAllocations)
      .values(allocations.map((a) => ({ ...a, investorId: id })))
      .returning();

    return c.json(successResponse(inserted));
  },
);
