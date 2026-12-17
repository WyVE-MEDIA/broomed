const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const { resolve } = require("node:path");
const vm = require("node:vm");

const widget = readFileSync(resolve(__dirname, "../../src/widget.js"), "utf8");
const start = widget.indexOf("  async function scanAndPlanFolder(");
const end = widget.indexOf("  // ─── Gesture:", start);
assert.ok(start >= 0 && end > start, "widget planner was not found");

async function runPlanner(response) {
  const calls = [];
  const approvalCards = [];
  const notices = [];
  let pending = [{ stale: true }];
  const preview = { operation: { id: "native-move", source: "/fixture/report.txt", destination: "/fixture/Documents/report.txt" }, ai_result: { category: "Documents" } };
  const inv = async (command) => {
    calls.push(command);
    if (command === "scan_directory_cmd") return ["/fixture/report.txt"];
    if (command === "plan_organize_cmd") {
      if (response === "error") throw new Error("native planner failed");
      if (response === "valid") return { plan_id: "native-plan", previews: [preview] };
      return response === "empty" ? { plan_id: null, previews: [] } : null;
    }
    throw new Error("Unexpected native command: " + command);
  };
  const context = {
    getInvoke: () => inv,
    invoke: null,
    appState: "idle",
    planRequest: 0,
    setStatus() {},
    showToast: (value) => notices.push(value),
    closeAllFlyouts: async () => {},
    savePendingPlan: (plan) => { pending = plan; },
    showApprovalCard: async (folder, previews, _, planId) => approvalCards.push({ folder, previews, planId }),
  };

  vm.runInNewContext(widget.slice(start, end), context);
  await context.scanAndPlanFolder("/fixture");
  assert.deepEqual(calls, ["scan_directory_cmd", "plan_organize_cmd"]);
  assert.equal(pending, null, "a previous plan must no longer be actionable");
  if (response === "valid") {
    assert.equal(approvalCards.length, 1);
    assert.strictEqual(approvalCards[0].previews[0], preview);
    assert.equal(approvalCards[0].planId, "native-plan");
  } else {
    assert.deepEqual(approvalCards, [], response + ": no executable approval card");
    assert.match(notices.at(-1), response === "empty" ? /No safe moves/ : /Scan error/);
  }
}

async function runApply() {
  const applyStart = widget.indexOf("  async function executePlanDirectly(");
  assert.ok(applyStart >= 0 && applyStart < start);
  const calls = [];
  const context = {
    getInvoke: () => async (command, payload) => { calls.push([command, payload]); return ["move-1"]; },
    invoke: null,
  };
  vm.runInNewContext(widget.slice(applyStart, start), context);
  const rendererRows = [{ operation: { id: "move-1", destination: "/renderer-supplied-path" } }];
  await assert.rejects(context.executePlanDirectly(rendererRows, null), /Plan expired/);
  assert.deepEqual(calls, []);
  await context.executePlanDirectly(rendererRows, "native-token");
  assert.deepEqual(JSON.parse(JSON.stringify(calls)), [["execute_plan_cmd", { planId: "native-token", selectedIds: ["move-1"] }]]);
}

async function runRejectedApplyClick() {
  const start = widget.indexOf('  btnApprove?.addEventListener("click"');
  const end = widget.indexOf("  // ─── Plan Inspector Drawer Controls", start);
  assert.ok(start >= 0 && end > start);
  const problem = "Desktop moves require the same drive and a file system that supports hard links";
  let handler;
  let applyAttempts = 0;
  const notices = [];
  const context = {
    appState: "idle",
    pendingApproval: { previews: [{ operation: { id: "move-id" } }], planId: "token" },
    btnApprove: { addEventListener: (_, cb) => { handler = cb; } },
    executePlanDirectly: async () => { applyAttempts += 1; throw new Error(problem); },
    showToast: (text) => notices.push(text),
    setStatus: (_, status) => { context.appState = status; },
    savePendingPlan: (plan) => { context.pendingApproval = plan; },
    closeAllFlyouts: async () => {},
  };
  vm.runInNewContext(widget.slice(start, end), context);
  await handler();
  await handler();
  assert.equal(applyAttempts, 1, "invalidated plans must not retry");
  assert.equal(context.pendingApproval, null);
  assert.equal(context.appState, "error");
  assert.equal(notices.length, 1);
  assert.ok(notices[0].includes(problem));
  assert.match(notices[0], /Scan again to retry/);
  assert.doesNotMatch(notices[0], /Organized/);
}

async function runUndo() {
  const start = widget.indexOf('  menuUndoLast?.addEventListener("click"');
  const end = widget.indexOf("  menuSettings?.addEventListener", start);
  assert.ok(start >= 0 && end > start);
  let handler;
  const calls = [];
  const notices = [];
  const context = {
    menuUndoLast: { addEventListener: (_, cb) => { handler = cb; } },
    getInvoke: () => async (command, payload) => { calls.push([command, payload]); return []; },
    invoke: null,
    closeAllFlyouts: async () => {},
    showToast: (text) => notices.push(text),
  };
  vm.runInNewContext(widget.slice(start, end), context);
  await handler({ stopPropagation() {} });
  assert.deepEqual(JSON.parse(JSON.stringify(calls)), [["undo_last_cmd", { count: 1 }]]);
  assert.deepEqual(notices, ["No completed move to undo"]);
}

(async () => {
  for (const result of ["error", "empty", "invalid", "valid"]) {
    await runPlanner(result);
  }
  await runApply();
  await runRejectedApplyClick();
  await runUndo();
  console.log("Native widget plan and apply IPC outcomes passed.");
})().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
