const { test } = require("node:test");
const assert = require("node:assert");
const { EventLoop } = require("../src/loop");
const { configureFairTimers } = require("../src/configure");

test("timers fairness: budget 2 per tick splits due work across ticks", () => {
  const loop = new EventLoop();
  const log = [];

  // Set budget: only 2 timers per tick
  configureFairTimers(loop, { perTick: 2 });

  loop.runScript(() => {
    // Five timers all due at t=0
    for (let i = 1; i <= 5; i++) {
      loop.setTimeout(() => log.push(`t0-${i}@${loop.nowMs()}`), 0);
    }
  });

  // Run a single "tick": only first 2 should run at t=0, rest postponed to t=1
  loop.runFor(0);
  assert.deepStrictEqual(log, ["t0-1@0", "t0-2@0"]);

  // Advance 1ms (next tick); next 2 run at t=1
  loop.runFor(1);
  assert.deepStrictEqual(log, ["t0-1@0", "t0-2@0", "t0-3@1", "t0-4@1"]);

  // Advance another 1ms; the final one runs at t=2
  loop.runFor(1);
  assert.deepStrictEqual(log, [
    "t0-1@0",
    "t0-2@0",
    "t0-3@1",
    "t0-4@1",
    "t0-5@2",
  ]);
});
