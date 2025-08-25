// src/core/close.js
// Close callbacks + close phase

function createClose({ queues, trace }) {
    const closeCbs = []; // [cb]

    function onClose(cb) {
        closeCbs.push(cb);
    }
    function hasWork() {
        return closeCbs.length > 0;
    }

    function runClose() {
        if (!closeCbs.length) return false;
        trace("PHASE", "close");
        const q = closeCbs.splice(0, closeCbs.length);
        for (const cb of q) {
            trace("CALL", "close");
            cb();
            queues.afterEveryCallback();
        }
        return true;
    }

    return { onClose, hasWork, runClose };
}

module.exports = { createClose };
