// src/core/timers.js
// Timers heap and phase runner: setTimeout, setInterval, clearTimeout
// Reschedules intervals with NO DRIFT (anchor on previous scheduled time)
// Adds optional fairness: limit how many timers run per tick (budget). Remaining
// due timers at the same timestamp are postponed to now+1ms.

function createTimers({
    clock,
    queues,
    trace,
    guard = 100_000,
    timersBudgetPerTick = Infinity,
}) {
    let nextId = 1;
    const timers = []; // [{ id, time, cb, interval }]

    // Optional fairness budget (mutable via _setBudgetPerTick)
    let budgetPerTick = timersBudgetPerTick;

    function schedule(cb, time, interval = 0) {
        const id = nextId++;
        timers.push({ id, time, cb, interval });
        return id;
    }

    function setTimeout_(cb, delay = 0) {
        const when = clock.nowMs() + Math.max(0, Number(delay) || 0);
        return schedule(cb, when, 0);
    }

    function setInterval_(cb, interval) {
        const iv = Math.max(1, Number(interval) || 1);
        const when = clock.nowMs() + iv;
        return schedule(cb, when, iv); // ensure interval value is stored
    }

    function clearTimeout_(id) {
        const idx = timers.findIndex((t) => t.id === id);
        if (idx >= 0) timers.splice(idx, 1);
    }

    function nextEventTime() {
        if (!timers.length) return Infinity;
        let min = Infinity;
        for (const t of timers) if (t.time < min) min = t.time;
        return min;
    }

    function runDueTimersOnce() {
        const now = clock.nowMs();
        let due = timers.filter((t) => t.time <= now);
        if (!due.length) return false;

        // Stable ordering: by time then id
        due.sort((a, b) => a.time - b.time || a.id - b.id);
        trace("PHASE", "timers");

        // Apply fairness budget
        const limit = Number.isFinite(budgetPerTick)
            ? Math.max(0, budgetPerTick)
            : due.length;
        const toRun = due.slice(0, limit);
        const leftover = due.slice(limit); // still t.time <= now

        // Remove all due from active heap once (we'll reinsert leftovers and intervals)
        for (const t of due) {
            const idx = timers.indexOf(t);
            if (idx >= 0) timers.splice(idx, 1);
        }

        // Run up to budget
        for (const t of toRun) {
            trace(
                "CALL",
                `timer@${t.time}${t.interval ? ` (interval ${t.interval})` : ""}`,
            );
            t.cb();
            queues.afterEveryCallback();

            // NO-DRIFT RESCHEDULE for intervals (anchor on scheduled time)
            if (t.interval > 0) {
                let next = t.time + t.interval;
                while (next <= clock.nowMs()) next += t.interval;
                t.time = next;
                timers.push(t);
            }
        }

        // Postpone leftover *due* timers to next tick: now + 1ms
        if (leftover.length) {
            for (const t of leftover) {
                t.time = now + 1; // move just the scheduled time
                timers.push(t);
            }
        }

        return toRun.length > 0;
    }

    // Allow external config without touching loop.js
    function _setBudgetPerTick(n) {
        budgetPerTick = Number.isFinite(n) ? Math.max(0, n) : Infinity;
    }

    return {
        setTimeout: setTimeout_,
        setInterval: setInterval_,
        clearTimeout: clearTimeout_,
        nextEventTime,
        runDueTimersOnce,
        _setBudgetPerTick,
        _debug: { timers },
    };
}

module.exports = { createTimers };
