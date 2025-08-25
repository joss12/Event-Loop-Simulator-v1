// src/core/io.js
// Deterministic I/O readiness + poll phase

function createIO({ clock, queues, trace }) {
    const ioFuture = []; // [{ time, name, cb }]
    const pending = []; // [cb]
    let needCheck = false; // signal to run check after any poll callback

    function ioPoll(name, delay, cb) {
        const when = clock.nowMs() + Math.max(0, Number(delay) || 0);
        ioFuture.push({ time: when, name, cb });
    }

    function nextEventTime() {
        if (!ioFuture.length) return Infinity;
        let min = Infinity;
        for (const e of ioFuture) if (e.time < min) min = e.time;
        return min;
    }

    function moveReadyIOToPending() {
        const now = clock.nowMs();
        const ready = ioFuture.filter((e) => e.time <= now);
        if (!ready.length) return;
        ready.sort((a, b) => a.time - b.time);
        for (const r of ready) {
            const idx = ioFuture.indexOf(r);
            if (idx >= 0) ioFuture.splice(idx, 1);
            pending.push(() => r.cb(r.name));
        }
    }

    function runOnePending() {
        if (!pending.length) return false;
        trace("PHASE", "poll");
        const cb = pending.shift();
        trace("CALL", "io");
        cb();
        queues.afterEveryCallback();
        needCheck = true;
        return true;
    }

    function shouldRunCheckAfterPoll() {
        return needCheck;
    }
    function resetCheckFlag() {
        needCheck = false;
    }

    return {
        ioPoll,
        nextEventTime,
        moveReadyIOToPending,
        runOnePending,
        shouldRunCheckAfterPoll,
        resetCheckFlag,
    };
}

module.exports = { createIO };
