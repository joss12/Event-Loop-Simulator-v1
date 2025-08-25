const { test } = require("node:test");
const assert = require("node:assert");
const { EventLoop } = require("../src/loop");
const { configureFairImmediates } = require("../src/configure");

test("check fairness: budget 2 per tick drains immediates across ticks", () => {
    const loop = new EventLoop();
    const log = [];

    // Only 2 immediates per tick
    configureFairImmediates(loop, { perTick: 2 });

    loop.runScript(() => {
        for (let i = 1; i <= 5; i++) {
            loop.setImmediate(() => log.push(`imm-${i}@${loop.nowMs()}`));
        }
    });

    // first tick: 2 items
    loop.runFor(0);
    assert.deepStrictEqual(log, ["imm-1@0", "imm-2@0"]);

    // second tick: 2 more
    loop.runFor(1);
    assert.deepStrictEqual(log, ["imm-1@0", "imm-2@0", "imm-3@1", "imm-4@1"]);

    // third tick: last 1
    loop.runFor(1);
    assert.deepStrictEqual(log, [
        "imm-1@0",
        "imm-2@0",
        "imm-3@1",
        "imm-4@1",
        "imm-5@2",
    ]);
});
