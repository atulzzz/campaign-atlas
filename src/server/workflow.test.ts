import assert from "node:assert/strict";
import test from "node:test";
import { canTransition, stageProgress } from "./workflow.js";

test("allows the happy-path workflow", () => {
  assert.equal(canTransition("queued", "planning"), true);
  assert.equal(canTransition("planning", "collecting"), true);
  assert.equal(canTransition("collecting", "analyzing"), true);
  assert.equal(canTransition("analyzing", "auditing"), true);
  assert.equal(canTransition("auditing", "completed"), true);
});

test("allows one bounded audit rework pass", () => {
  assert.equal(canTransition("auditing", "collecting"), true);
  assert.equal(canTransition("completed", "collecting"), false);
});

test("does not skip required workflow stages", () => {
  assert.equal(canTransition("queued", "completed"), false);
  assert.equal(canTransition("collecting", "completed"), false);
  assert.equal(canTransition("cancelled", "planning"), false);
});

test("completed work reports full progress", () => {
  assert.equal(stageProgress.completed, 100);
  assert.ok(stageProgress.auditing < stageProgress.completed);
});
