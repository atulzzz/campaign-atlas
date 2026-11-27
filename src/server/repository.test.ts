import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import type { ResearchBrief, ResearchReport } from "../shared/contracts.js";
import { TaskRepository } from "./repository.js";

const brief: ResearchBrief = {
  market: "印度尼西亚",
  campaign: "2026 · 11.11",
  platforms: ["Shopee"],
  dimensions: ["活动周期"],
  decision: "确认公开活动周期，作为测试验收依据",
  maxSources: 6,
};

test("persists tasks, ordered events and reports across repository reloads", () => {
  const directory = mkdtempSync(join(tmpdir(), "campaign-atlas-"));
  const dataPath = join(directory, "store.json");
  const first = new TaskRepository(dataPath);

  try {
    const task = first.createTask("task-1", brief, "demo");
    assert.equal(task.status, "queued");

    const created = first.appendEvent("task-1", {
      type: "task.created",
      stage: "queued",
      message: "created",
      progress: 5,
    });
    const planning = first.appendEvent("task-1", {
      type: "task.planning",
      stage: "planning",
      message: "planning",
      progress: 18,
    });

    assert.equal(created.seq, 1);
    assert.equal(planning.seq, 2);
    assert.deepEqual(
      first.listEventsAfter("task-1", 1).map((event) => event.seq),
      [2],
    );

    first.updateTaskStatus("task-1", "planning");
    const report: ResearchReport = {
      taskId: "task-1",
      generatedAt: new Date().toISOString(),
      sampleSize: 6,
      summary: "test report",
      cells: [],
      claims: [],
      evidence: [],
      recommendations: [],
      gaps: ["test gap"],
    };
    first.saveReport(report);
    first.close();

    const reloaded = new TaskRepository(dataPath);
    assert.equal(reloaded.requireTask("task-1").status, "planning");
    assert.deepEqual(
      reloaded.listEventsAfter("task-1", 0).map((event) => event.type),
      ["task.created", "task.planning"],
    );
    assert.equal(reloaded.getReport("task-1")?.summary, "test report");
    reloaded.close();
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});

test("prevents two repository instances from writing the same data file", () => {
  const directory = mkdtempSync(join(tmpdir(), "campaign-atlas-lock-"));
  const dataPath = join(directory, "store.json");
  const first = new TaskRepository(dataPath);

  try {
    assert.throws(
      () => new TaskRepository(dataPath),
      /Data store is already in use/,
    );
    first.close();

    const reopened = new TaskRepository(dataPath);
    reopened.close();
  } finally {
    try {
      first.close();
    } catch {
      // The first repository may already be closed by the assertions above.
    }
    rmSync(directory, { recursive: true, force: true });
  }
});
