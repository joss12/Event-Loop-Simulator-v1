// src/loop.js
// Orchestrator that wires: queues, clock, timers, io, check, close, trace.
// Tick phase order: timers -> poll -> check -> close
// After EVERY callback: nextTick FIRST, then microtasks (handled inside queues).

const { Trace } = require("./trace");
const { createQueues } = require("./core/queues");
const { createClock } = require("./core/clock");
const { createTimers } = require("./core/timers");
const { createIO } = require("./core/io");
const { createCheck } = require("./core/check");
const { createClose } = require("./core/close");

class EventLoop {
    constructor() {
        this._trace = new Trace();

        // Build clock BEFORE creating the trace-closure and modules
        this._clock = createClock();
        const trace = (type, detail) =>
            this._trace.add(this._clock.nowMs(), type, detail);

        // Core modules
        this._queues = createQueues({ trace, guard: 100_000 });
        this._timers = createTimers({
            clock: this._clock,
            queues: this._queues,
            trace,
        });
        this._io = createIO({ clock: this._clock, queues: this._queues, trace });
        this._check = createCheck({ queues: this._queues, trace });
        this._close = createClose({ queues: this._queues, trace });

        this._guard = 100_000;

        // One-check-per-timestamp limiter (fairness)
        this._lastCheckRunTs = null;

        // Optional: subdivide time jumps into idle steps for trace visibility
        this._idleStep = null; // ms; when set, advanceTo() becomes stepwise with PHASE "idle"
    }

    // ---- Trace API ----
    enableTrace(on = true) {
        this._trace.enable(on);
    }
    setTracer(fn) {
        this._trace.setTracer(fn);
    }
    getTrace() {
        return this._trace.getRecords();
    }
    clearTrace() {
        this._trace.clear();
    }

    // ---- Public API ----
    nextTick(cb) {
        this._queues.nextTick(cb);
    }
    queueMicrotask(cb) {
        this._queues.queueMicrotask(cb);
    }

    nowMs() {
        return this._clock.nowMs();
    }

    setTimeout(cb, delay = 0) {
        return this._timers.setTimeout(cb, delay);
    }
    setInterval(cb, interval) {
        return this._timers.setInterval(cb, interval);
    }
    clearTimeout(id) {
        this._timers.clearTimeout(id);
    }

    ioPoll(name, delay, cb) {
        this._io.ioPoll(name, delay, cb);
    }

    setImmediate(cb) {
        this._check.setImmediate(cb);
    }

    onClose(cb) {
        this._close.onClose(cb);
    }

    // Allow tests/CLI to adjust starvation guard deterministically
    setQueueGuard(n) {
        if (this._queues && typeof this._queues._setGuard === "function") {
            this._queues._setGuard(n);
        } else {
            throw new Error("Queue guard not configurable");
        }
    }

    // Optional: subdivide time jumps into idle steps and trace them
    setIdleStep(ms) {
        const n = Number(ms);
        this._idleStep = Number.isFinite(n) && n > 0 ? Math.floor(n) : null;
    }

    // ---- Internal helpers ----

    // Advance the virtual clock to target, optionally in "idle" steps for trace visibility
    _advanceWithIdle(target) {
        const now = this._clock.nowMs();
        if (target <= now) return;

        if (!this._idleStep) {
            this._clock.advanceTo(target);
            return;
        }

        let t = now;
        const step = this._idleStep;
        while (t < target) {
            const next = Math.min(t + step, target);
            // purely observational: record an idle phase for this interval
            this._trace.add(t, "PHASE", `idle ${t}->${next}`);
            this._clock.advanceTo(next);
            t = next;
        }
    }

    // Runs phases for the CURRENT timestamp exactly once,
    // allowing at most one check phase this timestamp.
    // Returns true if any work ran (so the caller can loop again).
    _processOneTickAtCurrentTime() {
        const now = this._clock.nowMs();

        // If a poll callback ran earlier, allow check once at this timestamp
        if (this._io.shouldRunCheckAfterPoll()) {
            if (this._lastCheckRunTs !== now && this._check.runCheck()) {
                this._lastCheckRunTs = now;
                this._io.resetCheckFlag();
                if (this._close.runClose()) return true;
                return true;
            }
        }

        // Timers due now
        if (this._timers.runDueTimersOnce()) {
            if (this._close.runClose()) return true;
            return true;
        }

        // Poll: move ready → pending, run one pending
        this._io.moveReadyIOToPending();
        if (this._io.runOnePending()) {
            // After poll, at most one check this timestamp
            if (this._lastCheckRunTs !== now && this._check.runCheck()) {
                this._lastCheckRunTs = now;
                if (this._close.runClose()) return true;
                return true;
            }
            if (this._close.runClose()) return true;
            return true;
        }

        // One check pass per timestamp (fairness)
        if (this._lastCheckRunTs !== now && this._check.runCheck()) {
            this._lastCheckRunTs = now;
            if (this._close.runClose()) return true;
            return true;
        }

        // Let close run even if no other phase did
        if (this._close.runClose()) return true;

        return false; // nothing ran at this timestamp
    }

    // ---- Execution surfaces ----
    runScript(fn) {
        this._trace.add(this._clock.nowMs(), "SCRIPT", "begin");
        fn();
        this._trace.add(this._clock.nowMs(), "SCRIPT", "end");

        // Flush nextTick/microtasks once before phase processing
        this._queues.afterEveryCallback();
        this._queues.flushAll();

        // Allow close callbacks even if no phases run yet
        this._close.runClose();
    }

    runFor(ms) {
        const target = this._clock.nowMs() + Math.max(0, Number(ms) || 0);

        // Flush immediate queues and close before time moves
        this._queues.flushAll();
        this._close.runClose();

        let steps = 0;
        while (steps++ < this._guard) {
            const now = this._clock.nowMs();

            // If we already ran CHECK at this timestamp and there are no timers/IO due,
            // AND the caller asked us to move forward, advance time *first*.
            const nextEvent = Math.min(
                this._timers.nextEventTime(),
                this._io.nextEventTime(),
            );
            if (
                target > now &&
                this._lastCheckRunTs === now &&
                (nextEvent === Infinity || nextEvent > now)
            ) {
                const jumpTo =
                    nextEvent === Infinity ? target : Math.min(target, nextEvent);
                this._advanceWithIdle(jumpTo);
                // Now try processing at the new time
                if (this._processOneTickAtCurrentTime()) continue;
                // If still nothing, loop; we may advance again
                continue;
            }

            // Try to do work at CURRENT time
            if (this._processOneTickAtCurrentTime()) {
                continue; // maybe more work still queued for the same time
            }

            // Nothing else at current time — advance time
            const nextT = Math.min(
                this._timers.nextEventTime(),
                this._io.nextEventTime(),
            );
            if (nextT === Infinity || nextT > target) {
                this._advanceWithIdle(target);
                // process once at new time; loop again if any phase ran
                if (this._processOneTickAtCurrentTime()) continue;
                break;
            }

            // Jump to next scheduled event and immediately process phases there
            this._advanceWithIdle(nextT);
            if (this._processOneTickAtCurrentTime()) continue;
            // If still nothing ran, loop again to attempt further advances
        }
    }

    runAll() {
        this._queues.flushAll();
        this._close.runClose();

        let steps = 0;
        while (steps++ < this._guard) {
            if (this._processOneTickAtCurrentTime()) {
                continue;
            }

            const nextT = Math.min(
                this._timers.nextEventTime(),
                this._io.nextEventTime(),
            );
            if (nextT === Infinity) break;

            this._advanceWithIdle(nextT);
            if (this._processOneTickAtCurrentTime()) continue;
        }
    }
}

module.exports = { EventLoop };
