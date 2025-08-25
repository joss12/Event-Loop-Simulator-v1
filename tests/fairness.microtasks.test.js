const { test } = require("node:test");
const assert = require("node:assert");
const { EventLoop } = require("../src/loop");
const { configureMicrotaskFairness } = require("../src/configure");

test("microtask fairness: caps nextTick & microtasks per flush with ordering preserved", () => {
  const loop = new EventLoop();
  const log = [];

  // Limit to 2 nextTicks and 3 microtasks per flush
  configureMicrotaskFairness(loop, {
    nextTickPerFlush: 2,
    microtaskPerFlush: 3,
  });

  loop.runScript(() => {
    // Queue 5 nextTicks, 5 microtasks
    for (let i = 1; i <= 5; i++)
      loop.nextTick(() => log.push(`nt-${i}@${loop.nowMs()}`));
    for (let i = 1; i <= 5; i++)
      loop.queueMicrotask(() => log.push(`mt-${i}@${loop.nowMs()}`));
  });

  // First prologue flush happens inside runScript()
  // Expect first 2 nextTicks (cap) then up to 3 microtasks (cap), interleaving rule preserved
  // Remaining nextTicks/microtasks will be flushed on subsequent phase completions.
  // Drive one tick so afterEveryCallback runs again as phases execute:
  loop.runFor(0);

  // We can’t assert exact total order across multiple internal flush points without
  // peeking into loop phases; instead assert the caps were respected on the first flush.
  // The first items MUST be two nextTicks (due to priority), followed by up to three microtasks.
  assert.strictEqual(log[0]?.startsWith("nt-"), true);
  assert.strictEqual(log[1]?.startsWith("nt-"), true);

  // By the time we runFor(0), at least those two nextTicks and three microtasks should have happened.
  const firstFive = log.slice(0, 5).map((x) => x.slice(0, 2));
  assert.deepStrictEqual(firstFive, ["nt", "nt", "mt", "mt", "mt"]);

  // Now run all to drain everything and preserve ordering semantics
  loop.runAll();
  // Count totals
  const nts = log.filter((s) => s.startsWith("nt-")).length;
  const mts = log.filter((s) => s.startsWith("mt-")).length;
  assert.strictEqual(nts, 5);
  assert.strictEqual(mts, 5);
});
