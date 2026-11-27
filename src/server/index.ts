import cors from "@fastify/cors";
import Fastify from "fastify";
import { loadConfig } from "./config.js";
import { DemoRunner } from "./demo-runner.js";
import { TaskRepository } from "./repository.js";
import { registerRoutes } from "./routes.js";

const config = loadConfig();
const app = Fastify({
  logger: {
    level: process.env.LOG_LEVEL ?? "info",
  },
});
const repository = new TaskRepository(config.dataPath);
const runner = new DemoRunner(repository);

await app.register(cors, {
  origin: true,
});
registerRoutes(app, repository, runner);

app.setErrorHandler((error, _request, reply) => {
  app.log.error(error);
  if ("issues" in error) {
    return reply.code(400).send({
      error: "Invalid request",
      issues: error.issues,
    });
  }
  return reply
    .code(error.statusCode && error.statusCode < 500 ? error.statusCode : 500)
    .send({
      error:
        error.statusCode && error.statusCode < 500
          ? error.message
          : "Internal server error",
    });
});

async function shutdown(signal: string): Promise<void> {
  app.log.info({ signal }, "shutting down");
  runner.stopAll();
  await app.close();
  repository.close();
  process.exit(0);
}

process.on("SIGINT", () => void shutdown("SIGINT"));
process.on("SIGTERM", () => void shutdown("SIGTERM"));

try {
  await app.listen({
    port: config.port,
    host: "0.0.0.0",
  });
} catch (error) {
  app.log.error(error);
  repository.close();
  process.exit(1);
}
