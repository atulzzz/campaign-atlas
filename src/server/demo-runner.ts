import type { ResearchPlan, ResearchTask } from "../shared/contracts.js";
import { buildDemoReport } from "./demo-data.js";
import { TaskRepository } from "./repository.js";
import { assertTransition, stageProgress } from "./workflow.js";

const DEMO_STEP_MS = 700;

export class DemoRunner {
  private readonly controllers = new Map<string, AbortController>();

  constructor(private readonly repository: TaskRepository) {}

  start(taskId: string, plan: ResearchPlan): void {
    if (this.controllers.has(taskId)) return;
    const controller = new AbortController();
    this.controllers.set(taskId, controller);

    void this.run(taskId, plan, controller.signal).finally(() => {
      this.controllers.delete(taskId);
    });
  }

  cancel(taskId: string): boolean {
    const controller = this.controllers.get(taskId);
    if (!controller) return false;
    controller.abort();
    this.transitionTo(taskId, "cancelled");
    this.repository.appendEvent(taskId, {
      type: "task.cancelled",
      stage: "cancelled",
      message: "任务已由用户取消",
      progress: stageProgress.cancelled,
    });
    return true;
  }

  stopAll(): void {
    for (const controller of this.controllers.values()) {
      controller.abort();
    }
    this.controllers.clear();
  }

  private async run(
    taskId: string,
    plan: ResearchPlan,
    signal: AbortSignal,
  ): Promise<void> {
    try {
      this.transitionTo(taskId, "planning");
      this.repository.appendEvent(taskId, {
        type: "task.planning",
        stage: "planning",
        message: "正在生成调研计划",
        progress: stageProgress.planning,
      });
      await pause(signal);

      this.repository.appendEvent(taskId, {
        type: "task.plan_ready",
        stage: "planning",
        message: `计划已生成：${plan.queryCount} 条查询，最多采集 ${plan.maxSources} 个来源`,
        progress: stageProgress.planning + 6,
        payload: { plan },
      });
      await pause(signal);

      this.transitionTo(taskId, "collecting");
      this.repository.appendEvent(taskId, {
        type: "task.collecting",
        stage: "collecting",
        message: "开始采集官方活动页、卖家大学和公开报道",
        progress: stageProgress.collecting,
        payload: { mode: "demo" },
      });
      await pause(signal);

      const task = this.repository.requireTask(taskId);
      const report = buildDemoReport(taskId, task.brief);
      for (const [index, evidence] of report.evidence.entries()) {
        this.repository.saveEvidence(evidence);
        this.repository.appendEvent(taskId, {
          type: "source.found",
          stage: "collecting",
          message:
            evidence.status === "insufficient"
              ? `${evidence.platform} · ${evidence.dimension} 未找到足够证据`
              : `${evidence.platform} · 找到 ${evidence.dimension} 证据`,
          progress: Math.min(64, stageProgress.collecting + index * 4),
          payload: { evidence },
        });
        await pause(signal, 350);
      }

      this.transitionTo(taskId, "analyzing");
      this.repository.appendEvent(taskId, {
        type: "task.analyzing",
        stage: "analyzing",
        message: "正在把证据整理为事实、推断和信息缺口",
        progress: stageProgress.analyzing,
      });
      await pause(signal);

      this.transitionTo(taskId, "auditing");
      this.repository.appendEvent(taskId, {
        type: "task.auditing",
        stage: "auditing",
        message: "正在审核引用、冲突和覆盖范围",
        progress: stageProgress.auditing,
        payload: { gaps: report.gaps.length },
      });
      await pause(signal);

      this.repository.saveReport(report);
      this.repository.appendEvent(taskId, {
        type: "task.report_ready",
        stage: "auditing",
        message: "报告已生成，包含引用与明确的信息缺口",
        progress: 96,
        payload: { report },
      });
      await pause(signal, 300);

      this.transitionTo(taskId, "completed");
      this.repository.appendEvent(taskId, {
        type: "task.completed",
        stage: "completed",
        message: "调研完成",
        progress: stageProgress.completed,
      });
    } catch (error) {
      if (signal.aborted) return;
      const task = this.repository.getTask(taskId);
      if (task && task.status !== "failed") {
        this.transitionTo(taskId, "failed");
        this.repository.appendEvent(taskId, {
          type: "task.failed",
          stage: "failed",
          message: error instanceof Error ? error.message : "未知错误",
          progress: stageProgress.failed,
        });
      }
    }
  }

  private transitionTo(taskId: string, next: ResearchTask["status"]): void {
    const task = this.repository.requireTask(taskId);
    if (task.status === next) return;
    assertTransition(task.status, next);
    this.repository.updateTaskStatus(taskId, next);
  }
}

function pause(signal: AbortSignal, ms = DEMO_STEP_MS): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal.aborted) {
      reject(new Error("Task cancelled"));
      return;
    }
    const timer = setTimeout(resolve, ms);
    signal.addEventListener(
      "abort",
      () => {
        clearTimeout(timer);
        reject(new Error("Task cancelled"));
      },
      { once: true },
    );
  });
}
