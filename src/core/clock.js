//clock.js
function createClock() {
    let now = 0;

    return {
        nowMs() {
            return now;
        },
        SetNow(t) {
            now = t;
        },
        advanceTo(t) {
            now = t;
        },
        advanceBy(ms) {
            now += Math.max(0, Number(ms) || 0);
        },
    };
}

module.exports = { createClock };
