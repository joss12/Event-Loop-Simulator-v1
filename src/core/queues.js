// src/core/queues.js
// Priority queues + drains with Node semantics.
// After EVERY callback: drain nextTick FIRST, then microtasks.
// While draining microtasks: ONLY drain nextTick if that microtask queued new ones.
// Fairness: caps per flush for nextTick and microtasks (Infinity by default).

function createQueues({ trace, guard = 100_000 }) {
    const nextTicks = [];
    const microtasks = [];

    // starvation guard (mutable)
    let maxGuard = guard;

    // fairness budgets per flush (mutable; Infinity by default)
    let nextTickBudgetPerFlush = Infinity;
    let microtaskBudgetPerFlush = Infinity;

    // ---- Internal unbounded drains (used by flushAll) ----
    function _drainNextTicksUnbounded() {
        let count = 0;
        while (nextTicks.length) {
            const cb = nextTicks.shift();
            trace("CALL", "nextTick");
            cb();
            if (++count > maxGuard) throw new Error("nextTick starvation");
        }
    }

    function _drainMicrotasksUnboundedInterleavedNextTick() {
        let count = 0;
        while (microtasks.length) {
            const beforeNT = nextTicks.length;
            const cb = microtasks.shift();
            trace("CALL", "microtask");
            cb();
            if (nextTicks.length > beforeNT) {
                // Only drain if this microtask queued new nextTicks
                _drainNextTicksUnbounded();
            }
            if (++count > maxGuard) throw new Error("microtask starvation");
        }
    }

    // ---- Limited drains that share a single-budget per flush ----
    function _drainNextTicksN(nMax) {
        let ran = 0;
        let guardCount = 0;
        while (nextTicks.length && ran < nMax) {
            const cb = nextTicks.shift();
            trace("CALL", "nextTick");
            cb();
            ran++;
            if (++guardCount > maxGuard) throw new Error("nextTick starvation");
        }
        return ran; // number consumed
    }

    function _drainMicrotasksNInterleavedNextTick(mMax, drainNextTickWithBudget) {
        let ran = 0;
        let guardCount = 0;
        while (microtasks.length && ran < mMax) {
            const beforeNT = nextTicks.length;
            const cb = microtasks.shift();
            trace("CALL", "microtask");
            cb();
            ran++;

            // If this microtask queued new nextTicks, drain them with remaining NT budget
            if (nextTicks.length > beforeNT) {
                drainNextTickWithBudget();
            }

            if (++guardCount > maxGuard) throw new Error("microtask starvation");
        }
        return ran;
    }

    const api = {
        // Enqueue
        nextTick(cb) {
            nextTicks.push(cb);
        },
        queueMicrotask(cb) {
            microtasks.push(cb);
        },

        // Introspection
        hasWork() {
            return nextTicks.length > 0 || microtasks.length > 0;
        },

        // Public drains used by loop after EVERY callback
        afterEveryCallback() {
            // Set up budgets that are shared across this *single* flush
            const ntFinite = Number.isFinite(nextTickBudgetPerFlush);
            const mtFinite = Number.isFinite(microtaskBudgetPerFlush);

            let ntRemain = ntFinite ? Math.max(0, nextTickBudgetPerFlush) : Infinity;
            let mtRemain = mtFinite ? Math.max(0, microtaskBudgetPerFlush) : Infinity;

            // Helper drains using remaining budgets
            const drainNTWithBudget = () => {
                if (ntRemain <= 0) return;
                const used = _drainNextTicksN(ntRemain);
                ntRemain -= used;
            };

            const drainMTWithBudget = () => {
                if (mtRemain <= 0) return;
                const used = _drainMicrotasksNInterleavedNextTick(
                    mtRemain,
                    drainNTWithBudget,
                );
                mtRemain -= used;
            };

            // Drain nextTick first (respect budget or unbounded)
            if (ntFinite) drainNTWithBudget();
            else _drainNextTicksUnbounded();

            // Then drain microtasks (respect budget or unbounded).
            // Inside microtask drain, we only drain nextTick if a microtask queued new ones,
            // and even then we respect the *remaining* ntRemain budget.
            if (mtFinite) drainMTWithBudget();
            else _drainMicrotasksUnboundedInterleavedNextTick();
        },

        // Flush everything until both queues empty (used by runScript/run* prologues)
        flushAll() {
            let spins = 0;
            while (api.hasWork()) {
                // Prefer nextTick first (mirror afterEveryCallback semantics)
                if (nextTicks.length) {
                    const cb = nextTicks.shift();
                    trace("CALL", "nextTick");
                    cb();
                    api.afterEveryCallback();
                    continue;
                }
                if (microtasks.length) {
                    const beforeNT = nextTicks.length;
                    const cb = microtasks.shift();
                    trace("CALL", "microtask");
                    cb();
                    // Only drain if this microtask queued new nextTicks
                    if (nextTicks.length > beforeNT) {
                        _drainNextTicksUnbounded();
                    }
                    api.afterEveryCallback();
                    continue;
                }
                if (++spins > maxGuard) throw new Error("queue flush overflow");
            }
        },

        // Test / config APIs
        _setGuard(n) {
            maxGuard = Math.max(1, Number(n) || 1);
        },

        // Fairness configurators
        _setNextTickBudgetPerFlush(n) {
            nextTickBudgetPerFlush = Number.isFinite(n) ? Math.max(0, n) : Infinity;
        },
        _setMicrotaskBudgetPerFlush(n) {
            microtaskBudgetPerFlush = Number.isFinite(n) ? Math.max(0, n) : Infinity;
        },

        // For tests / debug
        _debug: { nextTicks, microtasks },
    };

    return api;
}

module.exports = { createQueues };
