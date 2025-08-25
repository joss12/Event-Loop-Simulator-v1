// src/configure.js
function configureFairTimers(loop, { perTick } = {}) {
    if (
        !loop ||
        !loop._timers ||
        typeof loop._timers._setBudgetPerTick !== "function"
    ) {
        throw new Error(
            "configureFairTimers: loop._timers._setBudgetPerTick not available",
        );
    }
    loop._timers._setBudgetPerTick(perTick);
}

function configureFairImmediates(loop, { perTick } = {}) {
    if (
        !loop ||
        !loop._check ||
        typeof loop._check._setBudgetPerTick !== "function"
    ) {
        throw new Error(
            "configureFairImmediates: loop._check._setBudgetPerTick not available",
        );
    }
    loop._check._setBudgetPerTick(perTick);
}

function configureQueueGuards(loop, { guard } = {}) {
    if (!loop || !loop._queues || typeof loop._queues._setGuard !== "function") {
        throw new Error(
            "configureQueueGuards: loop._queues._setGuard not available",
        );
    }
    loop._queues._setGuard(guard);
}

// NEW: microtask fairness configurator
function configureMicrotaskFairness(
    loop,
    { nextTickPerFlush, microtaskPerFlush } = {},
) {
    if (!loop || !loop._queues)
        throw new Error("configureMicrotaskFairness: queues missing");
    const q = loop._queues;
    if (
        typeof q._setNextTickBudgetPerFlush !== "function" ||
        typeof q._setMicrotaskBudgetPerFlush !== "function"
    ) {
        throw new Error(
            "configureMicrotaskFairness: queues configurators not available",
        );
    }
    if (nextTickPerFlush !== undefined)
        q._setNextTickBudgetPerFlush(nextTickPerFlush);
    if (microtaskPerFlush !== undefined)
        q._setMicrotaskBudgetPerFlush(microtaskPerFlush);
}

module.exports = {
    configureFairTimers,
    configureFairImmediates,
    configureQueueGuards,
    configureMicrotaskFairness, // NEW
};
