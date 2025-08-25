const { test } = require("node:test");
const assert = require("node:assert");
const { EventLoop } = require("../src/loop");

test("idle tracing subdivides time jumps into idle steps without changing semantics", () => {
  const loop = new EventLoop();
  loop.enableTrace(true);
  loop.setIdleStep(10); // 10ms idle steps

  loop.runScript(() => {
    loop.setTimeout(() => {}, 35); // one timer due at t=35
  });

  // No work at t=0; we will jump forward. With idleStep=10 we expect idle slices:
  // 0->10, 10->20, 20->30, 30->35 (last step is truncated)
  loop.runAll();

  const trace = loop.getTrace();
  const idle = trace.filter(
    (e) => e.type === "PHASE" && String(e.detail).startsWith("idle"),
  );
  const calls = trace.filter((e) => e.type === "CALL");

  // Verify the four idle steps
  assert.deepStrictEqual(
    idle.map((e) => e.detail),
    ["idle 0->10", "idle 10->20", "idle 20->30", "idle 30->35"],
  );

  // And ensure the timer still fires exactly once (semantics unchanged)
  const timers = calls.filter((e) => String(e.detail).startsWith("timer@"));
  assert.strictEqual(timers.length, 1);
  // The scheduled time is 35, so we expect timer@35
  assert.ok(String(timers[0].detail).includes("timer@35"));
});
