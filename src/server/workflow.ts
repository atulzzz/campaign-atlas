// 任务状态规则，定义任务状态流转规则，以及各个阶段的进度基准
import type { TaskStatus } from "../shared/contracts.js";

const transitions: Record<TaskStatus, readonly TaskStatus[]> = {
  queued: ["planning", "cancelled", "failed"],
  planning: ["collecting", "cancelled", "failed"],
  collecting: ["analyzing", "cancelled", "failed"],
  analyzing: ["auditing", "cancelled", "failed"],
  auditing: ["collecting", "completed", "cancelled", "failed"],
  completed: [],
  failed: [],
  cancelled: [],
};

export function canTransition(from: TaskStatus, to: TaskStatus): boolean {
  return transitions[from].includes(to);
}

export function assertTransition(from: TaskStatus, to: TaskStatus): void {
  if (!canTransition(from, to)) {
    throw new Error(`Invalid task transition: ${from} -> ${to}`);
  }
}

export const stageProgress: Record<TaskStatus, number> = {
  queued: 5,
  planning: 18,
  collecting: 46,
  analyzing: 68,
  auditing: 84,
  completed: 100,
  failed: 100,
  cancelled: 100,
};
