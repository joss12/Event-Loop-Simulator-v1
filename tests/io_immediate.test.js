// tests/io_immediate.test.js
const { test } = require("node:test");
const assert = require("node:assert");
const { EventLoop } = require("../src/loop");

test("Inside I/O: setImmediate beats setTimeout(0)", () => {
    const loop = new EventLoop();
    const log = [];

    loop.runScript(() => {
        loop.ioPoll("socket:data", 50, () => {
            log.push("io:socket:data");
            loop.setImmediate(() => log.push("immediate:from-io"));
            loop.setTimeout(() => log.push("timeout0:from-io"), 0);
        });
    });

    loop.runAll();

    assert.deepStrictEqual(log, [
        "io:socket:data",
        "immediate:from-io",
        "timeout0:from-io",
    ]);
});

test("Check phase drains multiple immediates after poll", () => {
    const loop = new EventLoop();
    const log = [];

    loop.runScript(() => {
        loop.ioPoll("db:ready", 20, () => {
            log.push("io:db:ready");
            loop.setImmediate(() => log.push("immediate:A"));
            loop.setImmediate(() => log.push("immediate:B"));
            loop.queueMicrotask(() => log.push("microtask:after-io"));
            loop.nextTick(() => log.push("nextTick:after-io"));
        });
    });

    loop.runAll();

    // After the poll callback, nextTick then microtasks drain (afterEveryCallback)
    // Then check phase runs and drains all immediates.
    assert.deepStrictEqual(log, [
        "io:db:ready",
        "nextTick:after-io",
        "microtask:after-io",
        "immediate:A",
        "immediate:B",
    ]);
});

test("If no I/O, timers phase runs before check → timeout(0) before setImmediate", () => {
    const loop = new EventLoop();
    const log = [];

    loop.runScript(() => {
        loop.setImmediate(() => log.push("immediate:plain"));
        loop.setTimeout(() => log.push("timeout0"), 0);
    });

    loop.runAll();

    // With no poll activity, the order is: timers → check
    assert.deepStrictEqual(log, ["timeout0", "immediate:plain"]);
});
