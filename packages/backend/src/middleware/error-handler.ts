import type { ErrorHandler } from "hono";
import { errorResponse } from "@aimoney/shared";
import { logger } from "./logger.js";
import { env } from "../config/env.js";

export const globalErrorHandler: ErrorHandler = (err, c) => {
  logger.error({ err: err.message, stack: err.stack }, "Unhandled error");

  if (err.message.includes("not found")) {
    return c.json(errorResponse("NOT_FOUND", err.message), 404);
  }

  if (err.message.includes("validation")) {
    return c.json(errorResponse("VALIDATION_ERROR", err.message), 400);
  }

  const message =
    env.NODE_ENV === "development"
      ? err.message
      : "An unexpected error occurred";

  return c.json(errorResponse("INTERNAL_ERROR", message), 500);
};
