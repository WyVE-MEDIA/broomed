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
  const preview = { operation: { id: "native-move" }, ai_result: { category: "Documents" } };
  const inv = async (command) => {
    calls.push(command);
    if (command === "scan_directory_cmd") return ["/fixture/report.txt"];
    if (command === "plan_organize_cmd") {
      if (response === "error") throw new Error("native planner failed");
      if (response === "valid") return [preview];
      return response === "empty" ? [] : null;
    }
    throw new Error("Unexpected native command: " + command);
  };
  const context = {
    getInvoke: () => inv,
    invoke: null,
    setStatus() {},
    showToast: (value) => notices.push(value),
    closeAllFlyouts: async () => {},
    savePendingPlan: (plan) => { pending = plan; },
    showApprovalCard: async (folder, previews) => approvalCards.push({ folder, previews }),
  };

  vm.runInNewContext(widget.slice(start, end), context);
  await context.scanAndPlanFolder("/fixture");
  assert.deepEqual(calls, ["scan_directory_cmd", "plan_organize_cmd"]);
  assert.equal(pending, null, "a previous plan must no longer be actionable");
  if (response === "valid") {
    assert.equal(approvalCards.length, 1);
    assert.strictEqual(approvalCards[0].previews[0], preview);
  } else {
    assert.deepEqual(approvalCards, [], response + ": no executable approval card");
    assert.match(notices.at(-1), response === "empty" ? /No safe moves/ : /Scan error/);
  }
}

(async () => {
  for (const result of ["error", "empty", "invalid", "valid"]) {
    await runPlanner(result);
  }
  console.log("Native widget planner outcomes: error, empty, invalid and valid passed.");
})().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
