// HTTP API 层，响应创建任务、读取任务、取消任务、读取报告和 SSE 事件请求
import { randomUUID } from "node:crypto";
import type { FastifyInstance } from "fastify";
import type {
  CreateTaskRequest,
  ResearchTask,
  TaskEvent,
} from "../shared/contracts.js";
import { buildPlan } from "./demo-data.js";
import { DemoRunner } from "./demo-runner.js";
import { TaskRepository } from "./repository.js";
import { parseResearchBrief } from "./validation.js";

interface TaskParams {
  id: string;
}

interface EventsQuery {
  after?: string;
}

export function registerRoutes(
  app: FastifyInstance,
  repository: TaskRepository,
  runner: DemoRunner,
): void {
  app.get("/api/health", async () => ({
    ok: true,
    mode: "demo",
    timestamp: new Date().toISOString(),
  }));

  app.post<{ Body: CreateTaskRequest }>(
    "/api/tasks",
    async (request, reply) => {
      const brief = parseResearchBrief(request.body?.brief);
      const task = repository.createTask(randomUUID(), brief, "demo");
      const plan = buildPlan(brief);

      repository.appendEvent(task.id, {
        type: "task.created",
        stage: "queued",
        message: "任务已创建，等待开始调研",
        progress: 5,
        payload: { mode: "demo" },
      });
      runner.start(task.id, plan);

      return reply.code(201).send({ task, plan });
    },
  );

  app.get<{ Params: TaskParams }>("/api/tasks/:id", async (request, reply) => {
    const task = repository.getTask(request.params.id);
    if (!task) {
      return reply.code(404).send({ error: "Task not found" });
    }
    return { task, plan: buildPlan(task.brief) };
  });

  app.get<{ Params: TaskParams; Querystring: EventsQuery }>(
    "/api/tasks/:id/events",
    async (request, reply) => {
      const task = repository.getTask(request.params.id);
      if (!task) {
        return reply.code(404).send({ error: "Task not found" });
      }

      const after = Number.parseInt(request.query.after ?? "0", 10);
      let lastSeq = Number.isFinite(after) && after > 0 ? after : 0;

      reply.hijack();
      reply.raw.writeHead(200, {
        "Content-Type": "text/event-stream; charset=utf-8",
        "Cache-Control": "no-cache, no-transform",
        Connection: "keep-alive",
        "X-Accel-Buffering": "no",
      });
      reply.raw.write("retry: 1000\n\n");

      let closed = false;
      request.raw.on("close", () => {
        closed = true;
      });

      while (!closed) {
        const events = repository.listEventsAfter(task.id, lastSeq);
        for (const event of events) {
          lastSeq = event.seq;
          reply.raw.write(
            `id: ${event.seq}\ndata: ${JSON.stringify(event)}\n\n`,
          );
        }

        const current = repository.getTask(task.id);
        if (
          current &&
          ["completed", "failed", "cancelled"].includes(current.status)
        ) {
          break;
        }

        await sleep(250);
        if (!closed) reply.raw.write(": keep-alive\n\n");
      }
      reply.raw.end();
    },
  );

  app.post<{ Params: TaskParams }>(
    "/api/tasks/:id/cancel",
    async (request, reply) => {
      const task = repository.getTask(request.params.id);
      if (!task) {
        return reply.code(404).send({ error: "Task not found" });
      }
      if (["completed", "failed", "cancelled"].includes(task.status)) {
        return reply
          .code(409)
          .send({ error: `Task is already ${task.status}` });
      }
      runner.cancel(task.id);
      return { task: repository.requireTask(task.id) };
    },
  );

  app.get<{ Params: TaskParams }>(
    "/api/tasks/:id/report",
    async (request, reply) => {
      const task = repository.getTask(request.params.id);
      if (!task) {
        return reply.code(404).send({ error: "Task not found" });
      }
      const report = repository.getReport(request.params.id);
      if (!report) {
        return reply.code(409).send({ error: "Report is not ready" });
      }
      return { report, task };
    },
  );
}

export type TaskEventPayload = TaskEvent;
export type TaskResponse = ResearchTask;

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
