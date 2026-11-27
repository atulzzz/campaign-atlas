import { resolve } from "node:path";

export interface AppConfig {
  port: number;
  dataPath: string;
  researchMode: "demo" | "live";
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): AppConfig {
  const port = Number(env.PORT ?? 8787);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error("PORT must be an integer between 1 and 65535");
  }

  const researchMode = env.RESEARCH_MODE === "live" ? "live" : "demo";

  return {
    port,
    dataPath: resolve(
      process.cwd(),
      env.DATA_PATH ?? "data/campaign-atlas.json",
    ),
    researchMode,
  };
}
