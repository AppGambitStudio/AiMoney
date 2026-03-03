import OpenAI from "openai";
import { env } from "../../config/env.js";

export const openrouter = new OpenAI({
  baseURL: "https://openrouter.ai/api/v1",
  apiKey: env.OPENROUTER_API_KEY,
  defaultHeaders: {
    "HTTP-Referer": "https://aimoney.dev",
    "X-Title": "AIMoney Portfolio Manager",
  },
});
