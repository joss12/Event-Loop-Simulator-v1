const { test } = require("node:test");
const assert = require("node:assert");
const { EventLoop } = require("../src/loop");

test("nextTick starvation guard triggers...", () => {
  const loop = new EventLoop();
  // Lower the guard hard to guarantee a throw
  if (typeof loop.setQueueGuard === "function") loop.setQueueGuard(20);

  // Use assert.throws() with a validation function
  assert.throws(
    () => {
      loop.runScript(() => {
        function spin() {
          // enqueue two each time to grow faster than the guard
          loop.nextTick(spin);
          loop.nextTick(spin);
        }
        loop.nextTick(spin);
      });
      // This attempts to flush queued nextTicks and should hit the guard
      loop.runAll();
    },
    (err) => {
      // Validation function: return true if error is acceptable
      return /nextTick starvation|queue flush overflow/.test(
        err.message || String(err),
      );
    },
    "Expected nextTick starvation error",
  );
});
