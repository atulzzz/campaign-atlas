import { z } from "zod";
import {
  PLATFORMS,
  RESEARCH_DIMENSIONS,
  type ResearchBrief,
} from "../shared/contracts.js";

const briefSchema = z.object({
  market: z.string().trim().min(2).max(80),
  campaign: z.string().trim().min(2).max(80),
  platforms: z
    .array(z.enum(PLATFORMS))
    .min(1, "至少选择一个平台")
    .max(PLATFORMS.length),
  dimensions: z
    .array(z.enum(RESEARCH_DIMENSIONS))
    .min(1, "至少选择一个调研维度")
    .max(RESEARCH_DIMENSIONS.length),
  decision: z.string().trim().min(5).max(500),
  maxSources: z.number().int().min(3).max(60),
});

export function parseResearchBrief(input: unknown): ResearchBrief {
  return briefSchema.parse(input);
}
