// 持久化层，保存和读取 Task、Event、Evidence、Report，让前端页面刷新或重启后依旧可以找回数据
import {
  closeSync,
  existsSync,
  mkdirSync,
  openSync,
  readFileSync,
  renameSync,
  unlinkSync,
  writeFileSync,
} from "node:fs";
import { dirname } from "node:path";
import { randomUUID } from "node:crypto";
import type {
  Evidence,
  ResearchBrief,
  ResearchReport,
  ResearchTask,
  TaskEvent,
  TaskEventType,
  TaskStatus,
} from "../shared/contracts.js";

interface StoredData {
  version: 1;
  nextEventId: number;
  tasks: Record<string, ResearchTask>;
  events: TaskEvent[];
  evidence: Record<string, Evidence>;
  reports: Record<string, ResearchReport>;
}

export interface EventInput {
  type: TaskEventType;
  stage: TaskStatus;
  message: string;
  progress: number;
  payload?: Record<string, unknown>;
}

/**
 * D1 persistence is deliberately dependency-free. The public repository
 * interface is stable so it can be replaced by SQLite without changing the API.
 */
export class TaskRepository {
  private data: StoredData;
  private readonly lockPath: string;
  private closed = false;

  constructor(private readonly filePath: string) {
    mkdirSync(dirname(filePath), { recursive: true });
    this.lockPath = `${filePath}.lock`;
    this.acquireLock();
    try {
      this.data = this.load();
    } catch (error) {
      this.releaseLock();
      throw error;
    }
  }

  close(): void {
    if (this.closed) return;
    try {
      this.persist();
    } finally {
      this.closed = true;
      this.releaseLock();
    }
  }

  createTask(
    id: string,
    brief: ResearchBrief,
    mode: ResearchTask["mode"],
  ): ResearchTask {
    const now = new Date().toISOString();
    const task: ResearchTask = {
      id,
      brief,
      mode,
      status: "queued",
      createdAt: now,
      updatedAt: now,
    };
    this.data.tasks[id] = task;
    this.persist();
    return task;
  }

  getTask(id: string): ResearchTask | null {
    return this.data.tasks[id] ?? null;
  }

  requireTask(id: string): ResearchTask {
    const task = this.getTask(id);
    if (!task) {
      throw new Error(`Task ${id} not found`);
    }
    return task;
  }

  updateTaskStatus(id: string, status: TaskStatus): ResearchTask {
    const task = this.requireTask(id);
    const updated: ResearchTask = {
      ...task,
      status,
      updatedAt: new Date().toISOString(),
    };
    this.data.tasks[id] = updated;
    this.persist();
    return updated;
  }

  appendEvent(taskId: string, input: EventInput): TaskEvent {
    this.requireTask(taskId);
    const taskEvents = this.data.events.filter(
      (event) => event.taskId === taskId,
    );
    const event: TaskEvent = {
      id: this.data.nextEventId,
      taskId,
      seq: (taskEvents.at(-1)?.seq ?? 0) + 1,
      type: input.type,
      stage: input.stage,
      message: input.message,
      progress: input.progress,
      payload: input.payload ?? {},
      createdAt: new Date().toISOString(),
    };
    this.data.nextEventId += 1;
    this.data.events.push(event);
    this.persist();
    return event;
  }

  listEventsAfter(taskId: string, seq: number): TaskEvent[] {
    return this.data.events
      .filter((event) => event.taskId === taskId && event.seq > seq)
      .sort((a, b) => a.seq - b.seq);
  }

  saveEvidence(evidence: Evidence): void {
    this.data.evidence[evidence.id] = evidence;
    this.persist();
  }

  saveReport(report: ResearchReport): void {
    this.data.reports[report.taskId] = report;
    this.persist();
  }

  getReport(taskId: string): ResearchReport | null {
    return this.data.reports[taskId] ?? null;
  }

  private load(): StoredData {
    if (!existsSync(this.filePath)) {
      return emptyData();
    }
    try {
      const parsed = JSON.parse(
        readFileSync(this.filePath, "utf8"),
      ) as Partial<StoredData>;
      return {
        ...emptyData(),
        ...parsed,
        version: 1,
        tasks: parsed.tasks ?? {},
        events: parsed.events ?? [],
        evidence: parsed.evidence ?? {},
        reports: parsed.reports ?? {},
      };
    } catch (error) {
      throw new Error(
        `Unable to read data store at ${this.filePath}: ${
          error instanceof Error ? error.message : "unknown error"
        }`,
      );
    }
  }

  private persist(): void {
    if (this.closed) {
      throw new Error(`Data store is already closed: ${this.filePath}`);
    }

    const temporaryPath = `${this.filePath}.${process.pid}.${randomUUID()}.tmp`;
    try {
      writeFileSync(
        temporaryPath,
        JSON.stringify(this.data, null, 2),
        "utf8",
      );
      renameWithRetry(temporaryPath, this.filePath);
    } finally {
      if (existsSync(temporaryPath)) {
        tryUnlink(temporaryPath);
      }
    }
  }

  private acquireLock(): void {
    for (let attempt = 0; attempt < 2; attempt += 1) {
      try {
        const descriptor = openSync(this.lockPath, "wx");
        writeFileSync(
          descriptor,
          JSON.stringify({
            pid: process.pid,
            createdAt: new Date().toISOString(),
          }),
          "utf8",
        );
        closeSync(descriptor);
        return;
      } catch (error) {
        if (!isFileExistsError(error)) throw error;

        if (attempt === 0 && removeStaleLock(this.lockPath)) {
          continue;
        }
        throw new Error(
          `Data store is already in use: ${this.filePath}. Stop the other API process or remove the stale lock after confirming its PID is not running.`,
        );
      }
    }
  }

  private releaseLock(): void {
    tryUnlink(this.lockPath);
  }
}

function emptyData(): StoredData {
  return {
    version: 1,
    nextEventId: 1,
    tasks: {},
    events: [],
    evidence: {},
    reports: {},
  };
}

function renameWithRetry(from: string, to: string): void {
  const delays = [20, 40, 80, 160, 320];
  for (let attempt = 0; attempt <= delays.length; attempt += 1) {
    try {
      renameSync(from, to);
      return;
    } catch (error) {
      if (!isTransientRenameError(error) || attempt === delays.length) {
        throw new Error(
          `Unable to persist data to ${to}: ${
            error instanceof Error ? error.message : "unknown error"
          }`,
        );
      }
      sleepSync(delays[attempt]);
    }
  }
}

function isTransientRenameError(error: unknown): boolean {
  const code = (error as NodeJS.ErrnoException | undefined)?.code;
  return code === "EPERM" || code === "EACCES" || code === "EBUSY";
}

function isFileExistsError(error: unknown): boolean {
  return (error as NodeJS.ErrnoException | undefined)?.code === "EEXIST";
}

function removeStaleLock(lockPath: string): boolean {
  try {
    const lock = JSON.parse(readFileSync(lockPath, "utf8")) as {
      pid?: number;
    };
    if (!lock.pid || isProcessRunning(lock.pid)) return false;
    unlinkSync(lockPath);
    return true;
  } catch {
    return false;
  }
}

function isProcessRunning(pid: number): boolean {
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    return (error as NodeJS.ErrnoException).code !== "ESRCH";
  }
}

function sleepSync(milliseconds: number): void {
  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, milliseconds);
}

function tryUnlink(path: string): void {
  try {
    unlinkSync(path);
  } catch (error) {
    if (!isFileMissingError(error)) throw error;
  }
}

function isFileMissingError(error: unknown): boolean {
  return (error as NodeJS.ErrnoException | undefined)?.code === "ENOENT";
}
