// tests/timers.test.js
const { test } = require("node:test");
const assert = require("node:assert");
const { EventLoop } = require("../src/loop");

test("Promise.then beats setTimeout(0)", () => {
    const loop = new EventLoop();
    const log = [];

    loop.runScript(() => {
        log.push("script");
        loop.queueMicrotask(() => log.push("microtask"));
        loop.setTimeout(() => log.push("timeout0"), 0);
    });

    // process everything
    loop.runAll();

    assert.deepStrictEqual(log, ["script", "microtask", "timeout0"]);
});

test("Timers fire in time order (stable for same-time)", () => {
    const loop = new EventLoop();
    const log = [];

    loop.runScript(() => {
        loop.setTimeout(() => log.push("t10"), 10);
        loop.setTimeout(() => log.push("t5:a"), 5);
        loop.setTimeout(() => log.push("t5:b"), 5);
    });

    loop.runAll();
    assert.deepStrictEqual(log, ["t5:a", "t5:b", "t10"]);
});

test("setInterval reschedules without drift at 100ms", () => {
    const loop = new EventLoop();
    const log = [];
    let id;

    loop.runScript(() => {
        id = loop.setInterval(() => {
            log.push(`tick@${loop.nowMs()}`);
            if (log.length >= 3) {
                loop.clearTimeout(id); // Node-style: clearTimeout also clears intervals
            }
        }, 100);
    });

    // advance 350ms of virtual time (enough to trigger 100, 200, 300)
    loop.runFor(350);
    //
    assert.deepStrictEqual(log, ["tick@100", "tick@200", "tick@300"]);
});
