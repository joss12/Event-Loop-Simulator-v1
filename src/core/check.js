// src/core/check.js
// setImmediate queue + fairness budget (per tick)

function createCheck({ queues, trace, checkBudgetPerTick = Infinity }) {
    const immediates = []; // [cb]
    let budgetPerTick = checkBudgetPerTick;

    function setImmediate_(cb) {
        immediates.push(cb);
    }
    function hasWork() {
        return immediates.length > 0;
    }

    function runCheck() {
        if (!immediates.length) return false;
        trace("PHASE", "check");

        const limit = Number.isFinite(budgetPerTick)
            ? Math.max(0, budgetPerTick)
            : immediates.length;
        const toRun = immediates.splice(0, limit); // leaves leftovers for next tick
        const ran = toRun.length;

        for (const cb of toRun) {
            trace("CALL", "immediate");
            cb();
            queues.afterEveryCallback();
        }
        return ran > 0;
    }

    function _setBudgetPerTick(n) {
        budgetPerTick = Number.isFinite(n) ? Math.max(0, n) : Infinity;
    }

    return {
        setImmediate: setImmediate_,
        hasWork,
        runCheck,
        _setBudgetPerTick,
        _debug: { immediates },
    };
}

module.exports = { createCheck };
